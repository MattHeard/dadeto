/** @typedef {Record<string, any>} Row */

/**
 * Match the signed session even when payment_intent.succeeded issued first.
 * Only exclusive tax may increase the fixed USD package price.
 * @param {Row} purchase Stored purchase.
 * @param {Row} session Verified Checkout object.
 * @returns {boolean} Whether the breakdown is safe to use.
 */
function matchesCheckout(purchase, session) {
  const details = session.total_details ?? {};
  const tax = details.amount_tax;
  return (
    session.id === purchase.checkoutSessionId &&
    session.payment_intent === purchase.stripePaymentIntentId &&
    session.metadata?.purchase_id === purchase.purchaseId &&
    session.metadata?.api_key_uuid === purchase.apiKeyUuid &&
    session.payment_status === 'paid' &&
    session.currency === 'usd' &&
    session.amount_subtotal === purchase.amountUsdMinor &&
    details.amount_shipping === 0 &&
    details.amount_discount === 0 &&
    Number.isSafeInteger(tax) &&
    tax >= 0 &&
    Number.isSafeInteger(session.amount_total) &&
    session.amount_total === purchase.amountUsdMinor + tax
  );
}

/**
 * Read the verified Checkout total without changing the credit pricing basis.
 * @param {Row} db Firestore client.
 * @param {Row} purchase Stored purchase.
 * @param {Row} [transaction] Active refund transaction.
 * @returns {Promise<number|null>} Gross cents, or null for missing or ambiguous evidence.
 */
export async function checkoutTotal(db, purchase, transaction) {
  if (!purchase.checkoutSessionId) return purchase.amountUsdMinor;
  const query = db
    .collection('payment-events')
    .where('purchaseId', '==', purchase.purchaseId);
  const snapshot = await (transaction ? transaction.get(query) : query.get());
  const sessions = snapshot.docs
    .map((/** @type {Row} */ doc) => doc.data().verifiedEvent)
    .filter(
      (/** @type {Row} */ event) => event?.type === 'checkout.session.completed'
    )
    .map((/** @type {Row} */ event) => event.data?.object ?? {});
  let gross = null;
  for (const session of sessions) {
    // A replay can identify the paid session without supplying price evidence.
    if (
      session.id === purchase.checkoutSessionId &&
      session.metadata?.purchase_id === purchase.purchaseId &&
      session.payment_status === 'paid' &&
      session.amount_total === undefined &&
      session.amount_subtotal === undefined &&
      session.total_details === undefined &&
      session.payment_intent === undefined
    )
      continue;
    if (!matchesCheckout(purchase, session)) return null;
    if (gross !== null && gross !== session.amount_total) return null;
    gross = session.amount_total;
  }
  return gross;
}

/**
 * Prorate the verified gross amount by the existing net refund quote.
 * Round down once in minor units, preserving the exact full refund.
 * @param {number} quote Net refund cents.
 * @param {number} net Package cents.
 * @param {number} gross Paid cents including tax.
 * @returns {number} Refund amount in cents.
 */
export function grossRefund(quote, net, gross) {
  return Number((BigInt(quote) * BigInt(gross)) / BigInt(net));
}

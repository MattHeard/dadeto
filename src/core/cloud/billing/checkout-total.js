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
  if (sessions.length !== 1 || !matchesCheckout(purchase, sessions[0]))
    return null;
  return sessions[0].amount_total;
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

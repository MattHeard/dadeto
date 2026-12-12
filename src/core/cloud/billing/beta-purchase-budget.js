import { hasFreshAudit } from './purchase-control.js';
/** @typedef {Record<string, any>} Store */

const packageCents = 1000;
const dailyCents = 5000;

/**
 * Hold pending and ambiguous sessions across midnight. A refund never
 * restores today's gross purchase capacity.
 * @param {Store} purchase Persisted purchase.
 * @param {string} day UTC admission date.
 * @returns {boolean} Whether capacity is still needed.
 */
function held(purchase, day) {
  if (purchase.status === 'expired') return false;
  const paid = purchase.paidAt?.toDate();
  return !paid || paid.toISOString().slice(0, 10) >= day;
}

/**
 * Serialize checkout admission across all customers. Only the transaction
 * that creates the purchase can proceed to Stripe. Completed retries use
 * the existing session lookup before this point.
 * @param {Store} db Firestore database.
 * @param {boolean} production Require explicit operator approval.
 * @returns {Function} Permission-first purchase writer.
 */
export function createBetaPurchaseWriter(db, production) {
  const purchases = db.collection('billing-purchases');
  const controls = db.collection('billing-controls');
  const budget = db.collection('billing-budgets').doc('checkout');
  return async (
    /** @type {unknown} */ permission,
    /** @type {Store} */ input
  ) => {
    void permission;
    if (
      input.amountUsdMinor !== packageCents ||
      input.currency !== 'usd' ||
      input.creditsIssued !== 10_000_000
    )
      throw new Error('Invalid beta package');
    const ref = purchases.doc(input.purchaseId);
    return db.runTransaction(async (/** @type {Store} */ tx) => {
      if (
        production &&
        (await tx.get(controls.doc('purchases'))).data()?.enabled !== true
      )
        throw new Error('Purchase approval revoked');
      if (production && !hasFreshAudit(await tx.get(controls.doc('audit'))))
        throw new Error('Billing audit is stale');
      if ((await tx.get(controls.doc('suspension'))).exists)
        throw new Error('Purchases suspended');
      if ((await tx.get(ref)).exists)
        throw Object.assign(new Error('Checkout already reserved'), {
          code: 'idempotency_key_in_use',
        });
      const snapshot = await tx.get(budget);
      const createdAt = snapshot.readTime.toDate();
      const day = createdAt.toISOString().slice(0, 10);
      const ids = snapshot.exists ? snapshot.data().ids : [];
      const active = [];
      for (const id of ids) {
        const previous = (await tx.get(purchases.doc(id))).data();
        if (held(previous, day)) active.push(id);
      }
      if ((active.length + 1) * packageCents > dailyCents)
        throw Object.assign(new Error('Daily purchase capacity exhausted'), {
          code: 'purchase_limit',
        });
      const purchase = {
        ...input,
        createdAt,
        status: 'pending',
        creditsRemaining: input.creditsIssued,
        refundedUsdMinor: 0,
      };
      tx.create(ref, purchase);
      tx.set(budget, { day, ids: [...active, input.purchaseId] });
      return purchase;
    });
  };
}

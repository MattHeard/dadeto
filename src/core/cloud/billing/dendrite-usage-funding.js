import { createPaidUsageFunding } from './billing-runtime-core.js';
import { createFundedUsageLedger } from './funded-usage-ledger.js';

/** @typedef {Record<string, any>} Store */
/** @typedef {{day: string, operationId: string, accountId: string, tier: 'anonymous'|'registered'|'paymentMethod', quote: import('./marketing-quote-core.js').PublishedQuote, billingUuid?: string, requestFingerprint?: string}} PricedAttempt */

/**
 * Derive a billing operation identity scoped to Dendrite funding.
 * @param {string} id Stable attempt ID.
 * @param {Store} input Persisted attempt identity.
 * @param {string} event Reservation or terminal event.
 * @returns {{uuid: string, operationType: string, operationAttemptId: string, eventId: string}} Billing identity.
 */
function paidIdentity(id, input, event) {
  const operationAttemptId = `dendrite-usage:${id}`;
  return {
    uuid: input.billingUuid,
    operationType: input.operationId,
    operationAttemptId,
    eventId: `${operationAttemptId}:${event}`,
  };
}

/**
 * Use the real credit lots and marketing funds for a priced Dendrite intent.
 * @param {Store} db Firestore database.
 * @returns {{readAttempt: (id: string) => Promise<Store|undefined>, reserve: (id: string, input: PricedAttempt, enqueue: (transaction: Store) => void) => Promise<Store>, resolve: (id: string, outcome: 'settled'|'released') => Promise<Store|undefined>}} Usage funding operations.
 */
export function createDendriteUsageFunding(db) {
  const attempts = 'dendrite-funded-usage';
  const ledger = createFundedUsageLedger(db, attempts, 'marketing-fund-days');
  const paid = createPaidUsageFunding(db);

  /**
   * Reserve funding and stage the accepted intent.
   * @param {string} id Stable attempt ID.
   * @param {PricedAttempt} input Account, operation and pinned price.
   * @param {(transaction: Store) => void} enqueue Stage the work.
   * @returns {Promise<Store>} Reservation result.
   */
  function reserve(id, input, enqueue) {
    return ledger.reserve(
      id,
      input,
      transaction =>
        input.billingUuid
          ? paid.prepare(transaction, {
              ...paidIdentity(id, input, 'reserve'),
              snapshotId: input.quote.snapshotId,
            })
          : Promise.resolve({ available: 0, stage() {} }),
      (transaction, accepted) => {
        if (accepted) enqueue(transaction);
      }
    );
  }

  /**
   * Resolve the original reservation from a durable outcome.
   * @param {string} id Stable attempt ID.
   * @param {'settled'|'released'} outcome Definitive outcome.
   * @returns {Promise<Store|undefined>} Resolved attempt.
   */
  function resolve(id, outcome) {
    return ledger.resolve(id, outcome, async (transaction, attempt) => {
      if (attempt.allocation.paidCredits > 0) {
        await paid.resolve(transaction, {
          ...paidIdentity(id, attempt, outcome),
          outcome: outcome === 'settled' ? 'success' : 'failure',
        });
      }
    });
  }

  return {
    readAttempt: async id =>
      (await db.collection(attempts).doc(id).get()).data(),
    reserve,
    resolve,
  };
}

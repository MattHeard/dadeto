import { planMarketingFunding } from './marketing-funding-core.js';

import { createFundedUsageLedger } from './funded-usage-ledger.js';

/** @typedef {Parameters<typeof planMarketingFunding>[0]} Tier */
/** @typedef {Parameters<typeof planMarketingFunding>[2] & {snapshotId: string}} Quote */
/** @typedef {Record<string, any>} Store */

/**
 * Use an isolated Firestore ledger to simulate marketing funding.
 * @param {Store} db Firestore interface.
 * @param {(transaction: Store) => void} [enqueue] Optional submission write staged in the same transaction.
 * @returns {object} Shadow reserve and resolve operations.
 */
export function createMarketingLedger(db, enqueue) {
  const poolsFor = (/** @type {string} */ day) =>
    db.collection('marketing-shadow-days').doc(day);
  const ledger = createFundedUsageLedger(
    db,
    'marketing-shadow-attempts',
    'marketing-shadow-days'
  );

  /**
   * Pin a decision and debit each allocation in a single transaction.
   * @param {string} attemptId Server-scoped attempt ID.
   * @param {{accountId: string, tier: Tier, paidBalance: number}} account Trusted eligibility and balance.
   * @param {Quote} quote Dated quote.
   * @param {Date} now Server time.
   * @returns {Promise<Store>} Stored decision.
   */
  function reserve(attemptId, account, quote, now) {
    const day = now.toISOString().slice(0, 10);
    const poolRef = poolsFor(day);
    const paidRef = poolRef.collection('paid').doc(account.accountId);
    return ledger.reserve(
      attemptId,
      { day, accountId: account.accountId, tier: account.tier, quote },
      async transaction => {
        const used = (await transaction.get(paidRef)).data()?.used ?? 0;
        return {
          available: Math.max(0, account.paidBalance - used),
          stage: amount => transaction.set(paidRef, { used: used + amount }),
        };
      },
      transaction => enqueue?.(transaction)
    );
  }

  /**
   * Restore the simulated paid balance for a released reservation.
   * @param {Store} transaction Firestore transaction.
   * @param {Store} attempt Stored reservation.
   * @param {string} outcome Terminal outcome.
   * @returns {Promise<void>}
   */
  async function restoreShadowPaid(transaction, attempt, outcome) {
    if (outcome !== 'released') return;
    const paidRef = poolsFor(attempt.day)
      .collection('paid')
      .doc(attempt.accountId);
    const { used } = (await transaction.get(paidRef)).data();
    transaction.set(paidRef, { used: used - attempt.allocation.paidCredits });
  }

  return {
    reserve,
    resolve: (
      /** @type {string} */ attemptId,
      /** @type {'settled'|'released'} */ outcome
    ) => ledger.resolve(attemptId, outcome, restoreShadowPaid),
  };
}

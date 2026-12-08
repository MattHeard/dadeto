import { planMarketingFunding } from './marketing-funding-core.js';

/** @type {Readonly<{anonymous: number, registered: number, paymentMethod: number}>} */
const dailyPools = Object.freeze({
  anonymous: 3_000_000,
  registered: 4_000_000,
  paymentMethod: 3_000_000,
});

/** @typedef {Parameters<typeof planMarketingFunding>[0]} Tier */
/** @typedef {Parameters<typeof planMarketingFunding>[2] & {snapshotId: string}} Quote */
/** @typedef {NonNullable<ReturnType<typeof planMarketingFunding>>} Allocation */
/** @typedef {{day: string, accountId: string, tier: Tier, quote: Quote, allocation: Allocation|null, status: 'reserved'|'settled'|'released'|'insufficient'}} Attempt */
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
  const attempts = db.collection('marketing-shadow-attempts');

  /**
   * Pin a decision and debit each allocation in a single transaction.
   * @param {string} attemptId Server-scoped attempt ID.
   * @param {{accountId: string, tier: Tier, paidBalance: number}} account Trusted eligibility and balance.
   * @param {Quote} quote Dated quote.
   * @param {Date} now Server time.
   * @returns {Promise<Attempt>} Stored decision.
   */
  function reserve(attemptId, account, quote, now) {
    const day = now.toISOString().slice(0, 10);
    const attemptRef = attempts.doc(attemptId);
    const poolRef = poolsFor(day);
    const paidRef = poolRef.collection('paid').doc(account.accountId);
    return db.runTransaction(async (/** @type {Store} */ transaction) => {
      const existing = (await transaction.get(attemptRef)).data();
      if (existing) return existing;

      const pools = (await transaction.get(poolRef)).data() ?? dailyPools;
      const used = (await transaction.get(paidRef)).data()?.used ?? 0;
      const allocation = planMarketingFunding(
        account.tier,
        { ...pools, paid: Math.max(0, account.paidBalance - used) },
        quote
      );
      const attempt = {
        day,
        accountId: account.accountId,
        tier: account.tier,
        quote,
        allocation,
        status: allocation ? 'reserved' : 'insufficient',
      };
      if (allocation) {
        transaction.set(poolRef, adjustPools(pools, allocation, -1));
        transaction.set(paidRef, { used: used + allocation.paidCredits });
      }
      transaction.create(attemptRef, attempt);
      enqueue?.(transaction);
      return attempt;
    });
  }

  /**
   * Finish a reservation once, returning released funding to the original day.
   * @param {string} attemptId Server-scoped attempt ID.
   * @param {'settled'|'released'} outcome Final outcome.
   * @returns {Promise<Attempt|undefined>} Stored outcome.
   */
  function resolve(attemptId, outcome) {
    const attemptRef = attempts.doc(attemptId);
    return db.runTransaction(async (/** @type {Store} */ transaction) => {
      const attempt = (await transaction.get(attemptRef)).data();
      if (attempt?.status !== 'reserved') return attempt;

      if (outcome === 'released') {
        const poolRef = poolsFor(attempt.day);
        const paidRef = poolRef.collection('paid').doc(attempt.accountId);
        const pools = (await transaction.get(poolRef)).data();
        const { used } = (await transaction.get(paidRef)).data();
        transaction.set(poolRef, adjustPools(pools, attempt.allocation, 1));
        transaction.set(paidRef, {
          used: used - attempt.allocation.paidCredits,
        });
      }
      const resolved = { ...attempt, status: outcome };
      transaction.set(attemptRef, resolved);
      return resolved;
    });
  }

  return { reserve, resolve };
}

/**
 * Apply the persisted allocation to the three subsidy pools.
 * @param {typeof dailyPools} pools Current remaining credits.
 * @param {Allocation} allocation Stored allocation.
 * @param {1|-1} direction Credit or debit.
 * @returns {typeof dailyPools} Next balances.
 */
function adjustPools(pools, { subsidies }, direction) {
  return {
    anonymous: pools.anonymous + direction * (subsidies.anonymous ?? 0),
    registered: pools.registered + direction * (subsidies.registered ?? 0),
    paymentMethod:
      pools.paymentMethod + direction * (subsidies.paymentMethod ?? 0),
  };
}

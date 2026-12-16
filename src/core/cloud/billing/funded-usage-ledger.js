import { planMarketingFunding } from './marketing-funding-core.js';

/** @type {Readonly<{anonymous: number, registered: number, paymentMethod: number}>} */
export const dailyPools = Object.freeze({
  anonymous: 3_000_000,
  registered: 4_000_000,
  paymentMethod: 3_000_000,
});

/** @typedef {Record<string, any>} Store */
/** @typedef {NonNullable<ReturnType<typeof planMarketingFunding>>} Allocation */
/** @typedef {Parameters<typeof planMarketingFunding>[0]} Tier */
/** @typedef {Parameters<typeof planMarketingFunding>[2] & {snapshotId: string}} Quote */
/** @typedef {{available: number, stage: (amount: number) => void}} PaidDebit */
/** @typedef {{operationId?: string, billingUuid?: string, requestFingerprint?: string, accountId: string, tier: Tier, quote: Quote, day: string}} FundedUsage */
/** @typedef {(transaction: Store) => Promise<PaidDebit>} ReadPaid */
/** @typedef {(transaction: Store, accepted: boolean) => void} Enqueue */
/** @typedef {(transaction: Store, attempt: Store, outcome: Outcome) => Promise<void>} ResolvePaid */
/** @typedef {'settled'|'released'} Outcome */
/** @typedef {{reserve: (attemptId: string, input: FundedUsage, readPaid: ReadPaid, enqueue: Enqueue) => Promise<Store>, resolve: (attemptId: string, outcome: Outcome, resolvePaid: ResolvePaid, stage?: (transaction: Store) => void) => Promise<Store|undefined>}} FundedLedger */

/**
 * Bind the funding transaction to an isolated set of collections.
 * @param {Store} db Firestore interface.
 * @param {string} attempts Attempt collection.
 * @param {string} days Pool collection.
 * @returns {FundedLedger} Reservation and resolution operations.
 */
export function createFundedUsageLedger(db, attempts, days) {
  const poolsFor = (/** @type {string} */ day) => db.collection(days).doc(day);
  const attemptFor = (/** @type {string} */ id) =>
    db.collection(attempts).doc(id);

  /**
   * Share allocation and reservation staging between live and shadow collections.
   * @param {string} attemptId Stable identity.
   * @param {FundedUsage} input Usage request.
   * @param {ReadPaid} readPaid Paid balance adapter.
   * @param {Enqueue} enqueue Work staging policy.
   * @returns {Promise<Store>} Persisted decision.
   */
  function reserve(attemptId, input, readPaid, enqueue) {
    const attemptRef = attemptFor(attemptId);
    const poolRef = poolsFor(input.day);
    return db.runTransaction(async (/** @type {Store} */ transaction) => {
      const existing = (await transaction.get(attemptRef)).data();
      if (existing) return existing;

      const pools = (await transaction.get(poolRef)).data() ?? dailyPools;
      validatePools(pools);
      const paid = await readPaid(transaction);
      // Preserve the historical pool key while deriving eligibility at reservation.
      const tier =
        input.tier === 'anonymous'
          ? 'anonymous'
          : paid.available > 0
            ? 'paymentMethod'
            : 'registered';
      const allocation = planMarketingFunding(
        tier,
        { ...pools, paid: paid.available },
        input.quote
      );
      const attempt = {
        ...input,
        tier,
        allocation,
        status: allocation ? 'reserved' : 'insufficient',
      };
      if (allocation) {
        paid.stage(allocation.paidCredits);
        transaction.set(poolRef, adjustPools(pools, allocation, -1));
      }
      transaction.create(attemptRef, attempt);
      enqueue(transaction, Boolean(allocation));
      return attempt;
    });
  }

  /**
   * Share outcome staging between live and shadow collections.
   * @param {string} attemptId Stable identity.
   * @param {Outcome} outcome Definitive outcome.
   * @param {ResolvePaid} resolvePaid Paid resolution adapter.
   * @param {(transaction: Store) => void} [stage] Commit accepted work with settlement.
   * @returns {Promise<Store|undefined>} Persisted outcome.
   */
  function resolve(attemptId, outcome, resolvePaid, stage) {
    const attemptRef = attemptFor(attemptId);
    return db.runTransaction(async (/** @type {Store} */ transaction) => {
      const attempt = (await transaction.get(attemptRef)).data();
      if (attempt?.status !== 'reserved') return attempt;

      if (outcome === 'released') {
        const poolRef = poolsFor(attempt.day);
        const pools = (await transaction.get(poolRef)).data();
        await resolvePaid(transaction, attempt, outcome);
        transaction.set(poolRef, adjustPools(pools, attempt.allocation, 1));
      } else {
        await resolvePaid(transaction, attempt, outcome);
        stage?.(transaction);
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
  const next = {
    anonymous: pools.anonymous + direction * (subsidies.anonymous ?? 0),
    registered: pools.registered + direction * (subsidies.registered ?? 0),
    paymentMethod:
      pools.paymentMethod + direction * (subsidies.paymentMethod ?? 0),
  };
  validatePools(next);
  return next;
}

/**
 * Reject corrupted pool balances before spending or restoring credits.
 * @param {typeof dailyPools} pools Persisted remaining balances.
 */
function validatePools(pools) {
  for (const [name, maximum] of Object.entries(dailyPools)) {
    const value = pools[/** @type {keyof typeof dailyPools} */ (name)];
    if (!Number.isSafeInteger(value) || value < 0 || value > maximum)
      throw new Error('Invalid marketing fund balance');
  }
}

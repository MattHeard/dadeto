import { createPaidUsageFunding } from './billing-runtime-core.js';
import { createFundedUsageLedger } from './funded-usage-ledger.js';
import { quoteDendriteUsage } from './marketing-quote-core.js';

/** @typedef {Record<string, any>} Store */
/** @typedef {{day: string, operationId: string, accountId: string, tier: 'anonymous'|'registered'|'paymentMethod', quote: import('./marketing-quote-core.js').PublishedQuote, billingUuid?: string, requestFingerprint?: string}} PricedAttempt */

/**
 * Read today's dated quote and distinguish a free intent from unavailable pricing.
 * @param {(day: string) => Promise<any>} readSnapshot Published snapshot reader.
 * @param {string} operationId Catalog intent.
 * @returns {Promise<{day: string, decision: ReturnType<typeof quoteDendriteUsage>}>} Published decision.
 */
export async function readUsageQuote(readSnapshot, operationId) {
  const day = new Date().toISOString().slice(0, 10);
  const snapshot = await readSnapshot(day).catch(() => null);
  return { day, decision: quoteDendriteUsage(snapshot, day, operationId) };
}

/**
 * Construct the pinned quote and trusted account fields for a reservation.
 * @param {string} day UTC valuation day.
 * @param {string} operationId Catalog intent.
 * @param {PricedAttempt['quote']} quote Published quote.
 * @param {Pick<PricedAttempt, 'accountId'|'tier'|'billingUuid'>} account Funding eligibility.
 * @returns {PricedAttempt} Persistable attempt input.
 */
export function createPricedUsageAttempt(day, operationId, quote, account) {
  return {
    day,
    operationId,
    quote,
    accountId: account.accountId,
    tier: account.tier,
    ...(account.billingUuid && { billingUuid: account.billingUuid }),
  };
}

/**
 * Bind the daily quote and trusted account lookup for a synchronous write.
 * @template {string|null} Uid
 * @param {Store} db Firestore database.
 * @param {string} operationId Catalog operation.
 * @param {{readSnapshot: (day: string) => Promise<any>, readAccount: (uid: Uid) => Promise<Parameters<typeof createPricedUsageAttempt>[3]>}} readers Pricing and eligibility readers.
 * @returns {{funding: ReturnType<typeof createDendriteUsageFunding>, readQuote: () => ReturnType<typeof readUsageQuote>, price: (quote: Awaited<ReturnType<typeof readUsageQuote>>, uid: Uid) => Promise<PricedAttempt>}} Bound write funding.
 */
export function bindDendriteWriteFunding(db, operationId, readers) {
  return {
    funding: createDendriteUsageFunding(db),
    readQuote: () => readUsageQuote(readers.readSnapshot, operationId),
    price: async ({ day, decision }, uid) => {
      if (decision?.mode !== 'per-use')
        throw new Error('Expected chargeable price');
      return createPricedUsageAttempt(
        day,
        operationId,
        decision.quote,
        await readers.readAccount(uid)
      );
    },
  };
}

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
 * Commit a synchronous write with its funding reservation, then settle it.
 * A reserved replay proves this write already committed in the same transaction.
 * @param {ReturnType<typeof createDendriteUsageFunding>} funding Funding service.
 * @param {string} id Stable operation attempt.
 * @param {PricedAttempt} input Trusted funding details.
 * @param {(transaction: Store) => void} write Stage the completed work.
 * @returns {Promise<Store>} Terminal funding decision.
 */
export async function commitFundedUsage(funding, id, input, write) {
  const attempt = await funding.reserve(id, input, write);
  if (attempt.status !== 'reserved') return attempt;
  if (attempt.requestFingerprint !== input.requestFingerprint) return attempt;

  const settled = await funding.resolve(id, 'settled');
  if (settled?.status !== 'settled')
    throw new Error('Dendrite usage settlement unavailable');
  return settled;
}

/**
 * Use the real credit lots and marketing funds for a priced Dendrite intent.
 * @param {Store} db Firestore database.
 * @returns {{readAttempt: (id: string) => Promise<Store|undefined>, reserve: (id: string, input: PricedAttempt, enqueue: (transaction: Store) => void) => Promise<Store>, resolve: (id: string, outcome: 'settled'|'released', stage?: (transaction: Store) => void) => Promise<Store|undefined>}} Usage funding operations.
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
   * @param {(transaction: Store) => void} [stage] Commit work in the settlement transaction.
   * @returns {Promise<Store|undefined>} Resolved attempt.
   */
  function resolve(id, outcome, stage) {
    return ledger.resolve(
      id,
      outcome,
      async (transaction, attempt) => {
        if (attempt.allocation.paidCredits > 0) {
          await paid.resolve(transaction, {
            ...paidIdentity(id, attempt, outcome),
            outcome: outcome === 'settled' ? 'success' : 'failure',
          });
        }
      },
      stage
    );
  }

  return {
    readAttempt: async id =>
      (await db.collection(attempts).doc(id).get()).data(),
    reserve,
    resolve,
  };
}

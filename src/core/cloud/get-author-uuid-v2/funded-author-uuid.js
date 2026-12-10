import * as usageFunding from '../billing/dendrite-usage-funding.js';
import { readIdempotencyKey } from './billable-operation.js';
import { createAuthorUuidResponse } from './response.js';

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {Record<string, any>} Store */
/** @typedef {import('./get-author-uuid-v2-core.js').RequestLike} RequestLike */
/** @typedef {{readSnapshot: (day: string) => Promise<any>, readAccount: (uid: string) => Promise<Store>, attemptId: (uid: string, key: string) => string, randomUUID: () => string}} FundingDependencies */
/** @typedef {{status: number, body: string|Record<string, unknown>}} Response */

const operationId = 'access-author-profile';

/**
 * Pin author profile pricing and settle after the UUID is durable.
 * @param {Store} db Firestore database.
 * @param {FundingDependencies} deps Pricing, identity, and UUID dependencies.
 * @returns {(allowEffects: AllowEffects, request: RequestLike, uid: string) => Promise<Response>} Authenticated funded handler.
 */
export function createFundedAuthorUuidHandler(db, deps) {
  const funding = usageFunding.createDendriteUsageFunding(db);
  const reserve = createAuthorFundingReservation(funding, deps);
  const resolveUuid = createTransactionalAuthorUuid(db, deps.randomUUID);
  return async (allowEffects, request, uid) => {
    const key = readIdempotencyKey(request);
    if (!key)
      return { status: 400, body: { error: 'idempotency_key_required' } };
    const id = deps.attemptId(uid, key);
    const attempt = await reserve(id, uid).catch(() => undefined);
    if (!attempt)
      return { status: 503, body: { error: 'pricing_unavailable' } };
    if (attempt.status === 'insufficient')
      return { status: 402, body: { error: 'insufficient_funds' } };
    if (attempt.status === 'released')
      return { status: 409, body: { error: 'idempotency_key_conflict' } };

    const uuid = await resolveUuid(allowEffects, uid).catch(() => null);
    if (!uuid)
      return { status: 503, body: { error: 'operation_outcome_unknown' } };
    if (attempt.status === 'reserved') {
      const result = await funding.resolve(id, 'settled').catch(() => null);
      if (result?.status !== 'settled')
        return { status: 503, body: { error: 'operation_settlement_pending' } };
    }
    return createAuthorUuidResponse(uuid);
  };
}

/**
 * Replay existing funding before fetching today's quote or eligibility.
 * @param {ReturnType<typeof usageFunding.createDendriteUsageFunding>} funding Funding store.
 * @param {FundingDependencies} deps Pricing and account readers.
 * @returns {(id: string, uid: string) => Promise<Store|null>} Reservation decision.
 */
function createAuthorFundingReservation(funding, deps) {
  return async (id, uid) => {
    const existing = await funding.readAttempt(id);
    if (existing) return existing;

    const day = new Date().toISOString().slice(0, 10);
    const decision = await usageFunding.readUsageQuote(
      deps.readSnapshot,
      day,
      operationId
    );
    if (!decision) return null;
    if (decision.mode === 'free') return { status: 'free' };

    const account = await deps.readAccount(uid);
    return funding.reserve(
      id,
      usageFunding.createPricedUsageAttempt(day, operationId, decision.quote, {
        accountId: uid,
        tier: account.tier,
        billingUuid: account.billingUuid,
      }),
      () => {}
    );
  };
}

/**
 * Reuse the same UUID across concurrent deliveries and ambiguous commits.
 * @param {Store} db Firestore database.
 * @param {() => string} randomUUID UUID generator.
 * @returns {(allowEffects: AllowEffects, uid: string) => Promise<string>} Durable UUID resolver.
 */
function createTransactionalAuthorUuid(db, randomUUID) {
  return (allowEffects, uid) => {
    void allowEffects;
    const author = db.collection('authors').doc(uid);
    return db.runTransaction(async (/** @type {Store} */ transaction) => {
      const uuid = (await transaction.get(author)).data()?.uuid;
      if (typeof uuid === 'string' && uuid) return uuid;
      const generated = randomUUID();
      transaction.set(author, { uuid: generated }, { merge: true });
      return generated;
    });
  };
}

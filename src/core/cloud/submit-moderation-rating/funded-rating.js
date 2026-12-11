import { NO_JOB_RESPONSE } from '../cloud-core.js';
import { bindDendriteWriteFunding as financeRating } from '../billing/dendrite-usage-funding.js';
import * as usageFunding from '../billing/dendrite-usage-funding.js';
import { createSubmissionAttempt } from '../billing/submission-attempt.js';

/** @typedef {Record<string, any>} Store */
/** @typedef {import('./submit-moderation-rating-core.js').FundedRating} FundedRating */
/** @typedef {{hashUsageRequest: (value: string) => string, randomUUID: () => string, readSnapshot: (day: string) => Promise<any>, readAccount: (uid: string) => Promise<Parameters<typeof usageFunding.createPricedUsageAttempt>[3]>, timestamp: () => unknown, deleteField: () => unknown}} RatingDependencies */

const operationId = 'submit-moderation-rating';
const ok = { status: 201, body: {} };
const conflict = { status: 409, body: 'idempotency_key_conflict' };

/**
 * @param {ReturnType<typeof usageFunding.createDendriteUsageFunding>} funding Funding service.
 * @param {string} id Attempt ID.
 * @param {Store} previous Stored funding.
 * @param {string} fingerprint Request identity.
 * @returns {Promise<import('./submit-moderation-rating-core.js').SubmitModerationRatingResponse>} Replay response.
 */
async function replayRating(funding, id, previous, fingerprint) {
  if (previous.requestFingerprint !== fingerprint) return conflict;
  if (previous.status === 'insufficient')
    return { status: 402, body: 'insufficient_funds' };
  const settled =
    previous.status === 'reserved'
      ? await funding.resolve(id, 'settled')
      : previous;
  return settled?.status === 'settled' ? ok : conflict;
}

/**
 * Persist a rating and clear precisely the assignment that was rated.
 * @param {Store} db Firestore database.
 * @param {RatingDependencies} deps Quote and Firestore field dependencies.
 * @returns {FundedRating} Funded rating handler after authentication.
 */
export function createFundedRating(db, deps) {
  const financing = financeRating(db, operationId, deps);
  const ratings = db.collection('moderationRatings');
  return async function rateAssignedVariant(uid, isApproved, key) {
    const { funding, readQuote, price } = financing;
    const identity = createSubmissionAttempt(deps, key, { isApproved }, [
      operationId,
      uid,
    ]);
    if (!identity?.metadata)
      return { status: 400, body: 'idempotency_key_required' };
    const { id } = identity;
    const { requestFingerprint } = identity.metadata;
    const rating = ratings.doc(id);
    const previous = await funding.readAttempt(id);
    if (previous)
      return replayRating(funding, id, previous, requestFingerprint);
    const existing = (await rating.get()).data();
    if (existing)
      return existing.requestFingerprint === requestFingerprint ? ok : conflict;

    const moderator = db.collection('moderators').doc(uid);
    const snapshot = await moderator.get();
    const variant = snapshot.data()?.variant;
    const variantPath = typeof variant === 'string' ? variant : variant?.path;
    if (typeof variantPath !== 'string' || !variantPath) return NO_JOB_RESPONSE;
    if (!snapshot.updateTime)
      throw new Error('Assigned moderator has no update time');
    const quote = await readQuote();
    if (!quote.decision) return { status: 503, body: 'pricing_unavailable' };

    const stage = (/** @type {Store} */ transaction) => {
      transaction.create(rating, {
        moderatorId: uid,
        variantId: `/${variantPath.replace(/^\/+/, '')}`,
        isApproved,
        ratedAt: deps.timestamp(),
        requestFingerprint,
      });
      transaction.update(
        moderator,
        { variant: deps.deleteField() },
        { lastUpdateTime: snapshot.updateTime }
      );
    };
    try {
      if (quote.decision.mode === 'free') {
        await db.runTransaction(stage);
        return ok;
      }
      const priced = await price(quote, uid);
      const result = await usageFunding.commitFundedUsage(
        funding,
        id,
        { ...priced, requestFingerprint },
        stage
      );
      return replayRating(funding, id, result, requestFingerprint);
    } catch (error) {
      const code = /** @type {{code?: number}} */ (error)?.code;
      if (code !== 6 && code !== 9) throw error;
      const committed = await funding.readAttempt(id);
      if (committed)
        return replayRating(funding, id, committed, requestFingerprint);
      return (await rating.get()).data()?.requestFingerprint ===
        requestFingerprint
        ? ok
        : conflict;
    }
  };
}

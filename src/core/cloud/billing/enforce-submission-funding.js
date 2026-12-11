import {
  createDendriteUsageFunding,
  createPricedUsageAttempt,
  readUsageQuote,
} from './dendrite-usage-funding.js';
import { submissionFundingRejected } from './submission-funding-errors.js';

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {Record<string, any>} Store */
/** @typedef {{authorId: string|null} & Record<string, unknown>} Submission */
/** @typedef {(permission: AllowEffects, db: Store, id: string, data: Submission) => Promise<void>} SaveSubmission */

/**
 * Bind the catalog operation and the collection used to queue accepted work.
 * @param {string} operationId Catalog operation.
 * @param {string} collection Submission collection.
 * @returns {(save: SaveSubmission, readSnapshot: (day: string) => Promise<any>, readAccount: (db: Store, authorId: string|null) => Promise<any>) => SaveSubmission} Funding writer factory.
 */
export function bindSubmissionFunding(operationId, collection) {
  return (save, readSnapshot, readAccount) => {
    return async (permission, db, id, data) => {
      const submission = db.collection(collection).doc(id);
      const funding = createDendriteUsageFunding(db);
      const fingerprint = data.requestFingerprint;
      const replay = async () => {
        if (typeof fingerprint !== 'string') return false;
        const previous =
          (await submission.get()).data() ?? (await funding.readAttempt(id));
        return reuseFundingDecision(previous, fingerprint);
      };
      if (await replay()) return;
      try {
        const day = new Date().toISOString().slice(0, 10);
        const decision = await readUsageQuote(readSnapshot, day, operationId);
        if (!decision) throw submissionFundingRejected('pricing_unavailable');
        if (decision.mode === 'free') {
          if (typeof fingerprint === 'string') await submission.create(data);
          else await save(permission, db, id, data);
          return;
        }

        const account = await readAccount(db, data.authorId);
        const attempt = await funding.reserve(
          id,
          {
            ...createPricedUsageAttempt(
              day,
              operationId,
              decision.quote,
              account
            ),
            ...(typeof fingerprint === 'string' && {
              requestFingerprint: fingerprint,
            }),
          },
          transaction => {
            transaction.create(submission, {
              ...data,
              fundedUsageAttemptId: id,
            });
          }
        );
        reuseFundingDecision(attempt, fingerprint);
      } catch (error) {
        // The create precondition arbitrates concurrent attempts, including across UTC days.
        if (
          /** @type {{code?: number}} */ (error)?.code !== 6 ||
          !(await replay())
        )
          throw error;
      }
    };
  };
}

/**
 * Validate a persisted decision before returning it to the caller.
 * @param {Store|undefined} previous Accepted submission or prior decision.
 * @param {unknown} fingerprint Digest of the normalized request.
 * @returns {boolean} Whether a previous accepted result was found.
 */
function reuseFundingDecision(previous, fingerprint) {
  if (!previous) return false;
  if (previous.requestFingerprint !== fingerprint)
    throw submissionFundingRejected('idempotency_key_conflict');
  if (previous.status === 'insufficient')
    throw submissionFundingRejected('insufficient_funds');
  return true;
}

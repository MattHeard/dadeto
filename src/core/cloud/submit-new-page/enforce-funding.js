import { createDendriteUsageFunding } from '../billing/dendrite-usage-funding.js';
import { quoteDendriteUsage } from '../billing/marketing-quote-core.js';
import { pageFundingRejected } from './submit-new-page-core.js';

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {Record<string, any>} Store */
/** @typedef {{authorId: string|null} & Record<string, unknown>} Submission */
/** @typedef {(permission: AllowEffects, db: Store, id: string, data: Submission) => Promise<void>} SaveSubmission */

/**
 * @param {SaveSubmission} save Underlying submission writer.
 * @param {(day: string) => Promise<any>} readSnapshot Daily pricing reader.
 * @param {(db: any, authorId: string|null) => Promise<any>} readAccount Trusted account lookup.
 * @returns {SaveSubmission} Funding-aware submission writer.
 */
export function enforcePageSubmissionFunding(save, readSnapshot, readAccount) {
  return async (permission, db, id, data) => {
    const submission = db.collection('pageFormSubmissions').doc(id);
    const funding = createDendriteUsageFunding(db);
    const fingerprint = data.requestFingerprint;
    const replay = async () => {
      if (typeof fingerprint !== 'string') return false;
      const previous =
        (await submission.get()).data() ?? (await funding.readAttempt(id));
      return reusePageFundingDecision(previous, fingerprint);
    };
    if (await replay()) return;
    try {
      const day = new Date().toISOString().slice(0, 10);
      const operationId = 'write-story-page';
      const snapshot = await readSnapshot(day).catch(() => null);
      const decision = quoteDendriteUsage(snapshot, day, operationId);
      if (!decision) throw pageFundingRejected('pricing_unavailable');
      if (decision.mode === 'free') {
        if (typeof fingerprint === 'string') await submission.create(data);
        else await save(permission, db, id, data);
        return;
      }

      const account = await readAccount(db, data.authorId);
      const attempt = await funding.reserve(
        id,
        {
          accountId: account.accountId,
          tier: account.tier,
          ...(account.billingUuid && { billingUuid: account.billingUuid }),
          ...(typeof fingerprint === 'string' && {
            requestFingerprint: fingerprint,
          }),
          day,
          operationId,
          quote: decision.quote,
        },
        transaction => {
          transaction.create(submission, { ...data, fundedUsageAttemptId: id });
        }
      );
      reusePageFundingDecision(attempt, fingerprint);
    } catch (error) {
      // The create precondition arbitrates concurrent attempts, including across UTC days.
      if (
        /** @type {{code?: number}} */ (error)?.code !== 6 ||
        !(await replay())
      )
        throw error;
    }
  };
}

/**
 * Validate a persisted decision before returning it to the caller.
 * @param {Store|undefined} previous Accepted submission or prior decision.
 * @param {unknown} fingerprint Digest of the normalized request.
 * @returns {boolean} Whether a previous accepted result was found.
 */
function reusePageFundingDecision(previous, fingerprint) {
  if (!previous) return false;
  if (previous.requestFingerprint !== fingerprint)
    throw pageFundingRejected('idempotency_key_conflict');
  if (previous.status === 'insufficient')
    throw pageFundingRejected('insufficient_funds');
  return true;
}

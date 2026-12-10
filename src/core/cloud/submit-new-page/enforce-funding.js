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
    const day = new Date().toISOString().slice(0, 10);
    const operationId = 'write-story-page';
    const snapshot = await readSnapshot(day).catch(() => null);
    const decision = quoteDendriteUsage(snapshot, day, operationId);
    if (!decision) throw pageFundingRejected('pricing_unavailable');
    if (decision.mode === 'free') {
      await save(permission, db, id, data);
      return;
    }

    const account = await readAccount(db, data.authorId);
    const submission = db.collection('pageFormSubmissions').doc(id);
    const attempt = await createDendriteUsageFunding(db).reserve(
      id,
      {
        accountId: account.accountId,
        tier: account.tier,
        ...(account.billingUuid && { billingUuid: account.billingUuid }),
        day,
        operationId,
        quote: decision.quote,
      },
      transaction => {
        transaction.create(submission, { ...data, fundedUsageAttemptId: id });
      }
    );
    if (attempt.status === 'insufficient')
      throw pageFundingRejected('insufficient_funds');
  };
}

import { info, warn } from 'firebase-functions/logger';
import { createMarketingLedger } from '../../core/cloud/billing/marketing-ledger-core.js';
import { enforcePageSubmissionFunding } from '../../core/cloud/submit-new-page/enforce-funding.js';
import { readDailySnapshot } from './daily-funding-price.js';
import { quoteStoryPageWrite } from '../../core/cloud/billing/marketing-quote-core.js';
import { readMarketingAccount } from './marketing-account.js';
/**
 * @param {Function} save Underlying submission writer.
 * @param {Record<string, string|undefined>} environment Runtime configuration.
 * @returns {Function} Shadow-aware submission writer.
 */
export function observePageSubmissionFunding(save, environment) {
  const readSnapshot = day => readDailySnapshot(environment, day);
  const readAccount = (db, authorId) => readMarketingAccount(db, authorId, environment.STRIPE_MARKETING_READ_KEY);
  if (environment.DENDRITE_USAGE_CHARGING_ENABLED === 'true') {
    return enforcePageSubmissionFunding(save, readSnapshot, readAccount);
  }
  if (!environment.DENDRITE_MARKETING_SHADOW_BUCKET) return save;
  return async (_permission, db, id, data) => {
    const submission = db.collection('pageFormSubmissions').doc(id);
    try {
      const now = new Date();
      const day = now.toISOString().slice(0, 10);
      const snapshot = await readSnapshot(day);
      const quote = quoteStoryPageWrite(snapshot, day);
      if (quote) {
        const account = await readAccount(db, data.authorId);
        const ledger = createMarketingLedger(db, transaction => {
          transaction.create(submission, {
            ...data,
            marketingShadowAttemptId: id,
          });
        });
        const attempt = await ledger.reserve(id, account, quote, now);
        info('page marketing shadow decision', {
          attemptId: id,
          status: attempt.status,
        });
        return;
      }
    } catch {
      warn('page marketing shadow reservation unavailable');
    }
    await submission.create(data).catch(error => {
      // A lost transaction response may hide an already committed enqueue.
      if (error.code !== 6) throw error;
    });
  };
}

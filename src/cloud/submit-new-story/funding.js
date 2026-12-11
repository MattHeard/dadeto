import { createHash } from 'node:crypto';
import { bindSubmissionFunding } from '../../core/cloud/billing/enforce-submission-funding.js';
import { readDailySnapshot } from '../submit-new-page/daily-funding-price.js';
import { readMarketingAccount } from '../submit-new-page/marketing-account.js';

const enforce = bindSubmissionFunding('start-story', 'storyFormSubmissions');

/**
 * @param {Record<string, string|undefined>} environment Pricing and rollout configuration.
 * @param {Parameters<typeof enforce>[0]} save Current story writer.
 */
export function createStorySubmissionFunding(environment, save) {
  if (environment.DENDRITE_STORY_CHARGING_ENABLED !== 'true')
    return { saveSubmission: save };
  return {
    hashUsageRequest: value => createHash('sha256').update(value).digest('hex'),
    saveSubmission: enforce(
      save,
      day => readDailySnapshot(environment, day),
      (db, authorId) =>
        readMarketingAccount(db, authorId, environment.STRIPE_MARKETING_READ_KEY)
    ),
  };
}

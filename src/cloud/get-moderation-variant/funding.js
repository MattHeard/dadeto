import { createHash, randomUUID } from 'node:crypto';
import { createFundedRead } from '../../core/cloud/billing/funded-read.js';
import { readDailySnapshot } from '../submit-new-page/daily-funding-price.js';
import { readMarketingAccount } from '../submit-new-page/marketing-account.js';

export function bindReviewFunding(db) {
  const env = process.env;
  if (env.DENDRITE_REVIEW_CHARGING_ENABLED !== 'true') return undefined;
  return createFundedRead(db, 'open-moderation-review', {
    randomUUID,
    hashUsageRequest: value => createHash('sha256').update(value).digest('hex'),
    readAccount: uid => readMarketingAccount(db, uid, env.STRIPE_MARKETING_READ_KEY),
    readSnapshot: day => readDailySnapshot(env, day),
  });
}

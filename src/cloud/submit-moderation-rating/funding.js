import { createHash, randomUUID } from 'node:crypto';
import { createFundedRating } from '../../core/cloud/submit-moderation-rating/funded-rating.js';
import { readDailySnapshot } from '../submit-new-page/daily-funding-price.js';
import { readMarketingAccount } from '../submit-new-page/marketing-account.js';

export function bindFundedRating(db, fields, environment) {
  if (environment.DENDRITE_RATING_CHARGING_ENABLED !== 'true') return undefined;
  return createFundedRating(db, {
    hashUsageRequest: value => createHash('sha256').update(value).digest('hex'),
    randomUUID,
    readSnapshot: day => readDailySnapshot(environment, day),
    readAccount: uid => readMarketingAccount(db, uid, environment.STRIPE_MARKETING_READ_KEY),
    timestamp: () => fields.serverTimestamp(),
    deleteField: () => fields.delete(),
  });
}

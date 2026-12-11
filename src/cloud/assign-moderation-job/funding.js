import { createHash, randomUUID } from 'node:crypto';
import { createFundedAssignment } from '../../core/cloud/assign-moderation-job/funded-assignment.js';
import { readDailySnapshot } from '../submit-new-page/daily-funding-price.js';
import { readMarketingAccount } from '../submit-new-page/marketing-account.js';

export function bindFundedAssignment(db, select) {
  const environment = process.env;
  if (environment.DENDRITE_ASSIGNMENT_CHARGING_ENABLED !== 'true') return undefined;
  return createFundedAssignment(db, {
    hashUsageRequest: value => createHash('sha256').update(value).digest('hex'),
    randomUUID,
    readSnapshot: day => readDailySnapshot(environment, day),
    readAccount: uid => readMarketingAccount(db, uid, environment.STRIPE_MARKETING_READ_KEY),
  }, select);
}

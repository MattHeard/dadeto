import { createHash, randomUUID } from 'node:crypto';
import { createFundedRead } from '../../core/cloud/billing/funded-read.js';
import { readDailySnapshot } from '../submit-new-page/daily-funding-price.js';
import { readMarketingAccount } from '../submit-new-page/marketing-account.js';
export function readContext(db, operationId, enabled, env) {
  const snapshots = new Map();
  const readSnapshot = day => {
    if (!snapshots.has(day)) snapshots.set(day, readDailySnapshot(env, day));
    return snapshots.get(day);
  };
  const run =
    enabled &&
    createFundedRead(db, operationId, {
      hashUsageRequest: value =>
        createHash('sha256').update(value).digest('hex'),
      randomUUID,
      readSnapshot,
      readAccount: uid =>
        readMarketingAccount(db, uid || null, env.STRIPE_MARKETING_READ_KEY),
    });
  return { run, readSnapshot };
}

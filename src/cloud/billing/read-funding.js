import { readOverview } from './overview.js';
import { createHash, randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { createFundedRead } from '../../core/cloud/billing/funded-read.js';
import { readDailySnapshot } from '../submit-new-page/daily-funding-price.js';
import { readMarketingAccount } from '../submit-new-page/marketing-account.js';
import { verifyBillingIdToken } from './firebase-auth.js';

/**
 * Apply funding only to GET handlers, leaving payment mutations untouched.
 * @param {any} db Firestore database.
 * @param {string} operationId Catalog read intent.
 * @param {any} handle Original read handler.
 * @returns {any} Configured read handler.
 */
export function bindBillingRead(db, operationId, handle) {
  const env = process.env;
  const enabled = env.DENDRITE_BILLING_READS_ENABLED === 'true';
  if (!enabled && operationId !== 'view-credit-packages') return handle;
  if (!getApps().length) initializeApp();
  return async request => {
    const overview = operationId === 'view-credit-packages' && request.overview;
    if (!enabled && !overview) return handle(request);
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
    const auth = request.authorization;
    let uid = '';
    if (auth || operationId === 'check-credit-purchase') {
      const match = typeof auth === 'string' && /^Bearer\s+(.+)$/i.exec(auth);
      const claims =
        match && (await verifyBillingIdToken(match[1]).catch(() => null));
      if (!claims?.uid)
        return { status: 401, body: { error: 'authentication_required' } };
      uid = claims.uid;
    }
    const read = async () => {
      const result = await handle(request);
      if (!overview || result.status !== 200) return result;
      const summary = await readOverview(db, uid, enabled, readSnapshot);
      return { status: 200, body: { ...result.body, summary } };
    };
    const result = run
      ? await run(uid, request.idempotencyKey, read)
      : await read();
    return typeof result.body === 'string'
      ? { status: result.status, body: { error: result.body } }
      : result;
  };
}

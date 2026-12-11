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
  if (env.DENDRITE_BILLING_READS_ENABLED !== 'true') return handle;
  if (!getApps().length) initializeApp();
  const run = createFundedRead(db, operationId, {
    hashUsageRequest: value => createHash('sha256').update(value).digest('hex'),
    randomUUID,
    readSnapshot: day => readDailySnapshot(env, day),
    readAccount: uid => readMarketingAccount(db, uid || null, env.STRIPE_MARKETING_READ_KEY),
  });
  return async request => {
    const auth = request.authorization;
    let uid = '';
    if (auth || operationId === 'check-credit-purchase') {
      const match = typeof auth === 'string' && /^Bearer\s+(.+)$/i.exec(auth);
      const claims = match && await verifyBillingIdToken(match[1]).catch(() => null);
      if (!claims?.uid) return { status: 401, body: { error: 'authentication_required' } };
      uid = claims.uid;
    }
    const result = await run(uid, request.idempotencyKey, () => handle(request));
    return typeof result.body === 'string'
      ? { status: result.status, body: { error: result.body } }
      : result;
  };
}

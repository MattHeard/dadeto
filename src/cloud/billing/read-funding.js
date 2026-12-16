import { readOverview } from './overview.js';
import { getApps, initializeApp } from 'firebase-admin/app';
import { readContext } from './read-context.js';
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
    const { run, readSnapshot } = readContext(db, operationId, enabled, env);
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

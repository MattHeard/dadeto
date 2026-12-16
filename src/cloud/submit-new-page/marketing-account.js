import { createFetchCredit } from '../../core/cloud/get-api-key-credit-v2/get-api-key-credit-v2-core.js';
/**
 * Read eligibility from the verified Firebase UID and credit ledger.
 * @param {any} db Firestore database.
 * @param {string|null} uid Previously verified UID.
 * @returns {Promise<{accountId: string, tier: 'anonymous'|'registered'|'paymentMethod', paidBalance: number, billingUuid?: string}>} Funding account.
 */
export async function readMarketingAccount(db, uid) {
  if (!uid)
    return { accountId: 'anonymous', tier: 'anonymous', paidBalance: 0 };
  const mapping = (
    await db.collection('billing-customers').doc(uid).get()
  ).data();
  if (typeof mapping?.apiKeyUuid !== 'string' || !mapping.apiKeyUuid) {
    return { accountId: uid, tier: 'registered', paidBalance: 0 };
  }
  const paidBalance = (await createFetchCredit(db)(mapping.apiKeyUuid)) ?? 0;
  if (!Number.isSafeInteger(paidBalance)) throw new Error('Invalid credit balance');
  return {
    accountId: uid,
    tier: paidBalance > 0 ? 'paymentMethod' : 'registered',
    billingUuid: mapping.apiKeyUuid,
    paidBalance: Math.max(0, paidBalance),
  };
}

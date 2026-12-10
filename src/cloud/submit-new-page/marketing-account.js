import { createFetchCredit } from '../../core/cloud/get-api-key-credit-v2/get-api-key-credit-v2-core.js';
/**
 * Read eligibility from the verified Firebase UID and Stripe's customer record.
 * @param {any} db Firestore database.
 * @param {string|null} uid Previously verified UID.
 * @param {string|undefined} stripeKey Restricted key for Stripe payment method reads.
 * @returns {Promise<{accountId: string, tier: 'anonymous'|'registered'|'paymentMethod', paidBalance: number, billingUuid?: string}>} Funding account.
 */
export async function readMarketingAccount(db, uid, stripeKey) {
  if (!uid)
    return { accountId: 'anonymous', tier: 'anonymous', paidBalance: 0 };
  const mapping = (
    await db.collection('billing-customers').doc(uid).get()
  ).data();
  if (typeof mapping?.apiKeyUuid !== 'string' || !mapping.apiKeyUuid) {
    return { accountId: uid, tier: 'registered', paidBalance: 0 };
  }
  const savedMethod = mapping.stripeCustomerId && await hasPaymentMethod(mapping.stripeCustomerId, stripeKey).catch(() => false);
  const paidBalance = (await createFetchCredit(db)(mapping.apiKeyUuid)) ?? 0;
  if (!Number.isSafeInteger(paidBalance)) throw new Error('Invalid credit balance');
  return {
    accountId: uid,
    tier: savedMethod ? 'paymentMethod' : 'registered',
    billingUuid: mapping.apiKeyUuid,
    paidBalance: Math.max(0, paidBalance),
  };
}
/**
 * @param {string} customerId Trusted billing customer mapping.
 * @param {string|undefined} stripeKey Restricted Stripe key.
 * @returns {Promise<boolean>} Presence of an attached payment method.
 */
async function hasPaymentMethod(customerId, stripeKey) {
  if (!stripeKey) throw new Error('Payment-method verification unavailable');
  const response = await fetch(
    `https://api.stripe.com/v1/customers/${encodeURIComponent(customerId)}/payment_methods?limit=1`,
    {
      headers: { Authorization: `Bearer ${stripeKey}` },
      signal: AbortSignal.timeout(2000),
    }
  );
  if (!response.ok) throw new Error('Payment-method verification failed');
  const payload = await response.json();
  if (!Array.isArray(payload.data))
    throw new Error('Invalid payment-method response');
  return payload.data.some(method => method.customer === customerId);
}

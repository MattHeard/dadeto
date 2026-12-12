import { jest } from '@jest/globals';
import { createPurchaseControl } from '../../../../src/core/cloud/billing/purchase-control.js';
import { createPublicBillingOffersHandler } from '../../../../src/core/cloud/billing/public-offers-core.js';
import { createCheckoutSessionHandler } from '../../../../src/core/cloud/create-checkout-session/create-checkout-session-core.js';

it('requires fresh explicit approval and honors an independent suspension', async () => {
  const docs = new Map();
  const db = {
    collection: name => ({
      doc: id => ({
        get: async () => ({
          readTime: { toMillis: () => 3000000 },
          data: () => docs.get(`${name}/${id}`),
          exists: docs.has(`${name}/${id}`),
        }),
      }),
    }),
  };
  const environment = { BILLING_ENABLED: 'true', DENDRITE_ENVIRONMENT: 'prod' };
  const billingEnabled = createPurchaseControl(db, environment);
  const listActivePackages = jest.fn(async () => []);
  const offers = createPublicBillingOffersHandler({
    billingEnabled,
    listActivePackages,
    getCurrentPricingSnapshot: async () => ({}),
  });
  const checkout = createCheckoutSessionHandler({
    billingEnabled,
    stripeConfigured: false,
  });
  /**
   *
   * @param {boolean} enabled Expected permission.
   */
  async function check(enabled) {
    listActivePackages.mockClear();
    await offers();
    expect(listActivePackages).toHaveBeenCalledTimes(enabled ? 1 : 0);
    expect((await checkout({}, {})).body.error.code).toBe(
      enabled ? 'payment_provider_unavailable' : 'billing_disabled'
    );
  }
  await check(false);
  docs.set('billing-controls/purchases', { enabled: 'true' });
  await check(false);
  docs.set('billing-controls/purchases', { enabled: true });
  await check(false);
  for (const checkedAt of [1, 3000001]) {
    docs.set('billing-controls/audit', { checkedAt });
    await check(false);
  }
  docs.set('billing-controls/audit', { checkedAt: 300000 });
  await check(true);
  docs.set('billing-controls/suspension', {});
  await check(false);
  docs.delete('billing-controls/suspension');
  await check(true);
  docs.set('billing-controls/purchases', { enabled: false });
  await check(false);
  await expect(createPurchaseControl({}, environment)()).resolves.toBe(false);
  environment.BILLING_ENABLED = 'false';
  await check(false);
});

it.each([
  [undefined, false],
  ['dev', false],
  ['t-1234abcd', true],
])('checks deployment %s', async (name, expected) => {
  expect(
    await createPurchaseControl(
      {},
      { BILLING_ENABLED: 'true', DENDRITE_ENVIRONMENT: name }
    )()
  ).toBe(expected);
});

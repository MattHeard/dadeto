import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createFirebaseTenantIdToken } from './get-author-uuid-v2-auth.js';

test.use({ screenshot: 'off', trace: 'off', video: 'off' });

function createBillingTestToken() {
  return createFirebaseTenantIdToken({
    apiKey: process.env.FIREBASE_API_KEY!,
    projectId: process.env.FIREBASE_PROJECT_ID!,
    tenantId: process.env.GET_AUTHOR_UUID_V2_TENANT_ID!,
    signerServiceAccount:
      process.env.GET_AUTHOR_UUID_V2_TEST_SIGNER_SERVICE_ACCOUNT!,
    uid: 'dadeto-gcp-test-real-stripe',
  });
}

test('purchase status authenticates a temporary Firebase tenant token', async ({
  request,
}) => {
  const url = new URL(process.env.DADETO_PURCHASE_STATUS_URL!);
  url.searchParams.set('session_id', 'cs_test_missing_fixture');
  const token = await createBillingTestToken();
  const response = await request.get(url.href, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.status()).toBe(404);
  await expect(response.json()).resolves.toEqual({
    error: 'purchase_not_found',
  });
});

test('Stripe Checkout credits the Dadeto purchase and a refund reverses it', async ({
  page,
  request,
}) => {
  test.skip(
    process.env.STRIPE_REAL_E2E !== 'true',
    'Uses an isolated Stripe sandbox'
  );
  test.setTimeout(180_000);

  const token = await createBillingTestToken();
  const headers = { Authorization: `Bearer ${token}` };

  const checkout = await request.post(process.env.DADETO_CHECKOUT_URL!, {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: { packageId: 'gcp-test-real-stripe' },
  });
  if (checkout.status() !== 201) {
    const body = await checkout.json().catch(() => ({}));
    const errorCode = body.error?.code ?? body.error;
    const code = /^[a-z_]{1,64}$/.test(errorCode) ? errorCode : 'unknown';
    throw new Error(
      `Dadeto checkout returned HTTP ${checkout.status()} (${code}).`
    );
  }
  const { checkoutSessionId, url } = await checkout.json();
  expect(checkoutSessionId).toMatch(/^cs_test_/);
  expect(new URL(url).origin).toBe('https://checkout.stripe.com');

  await page.goto(url);
  const email = page.locator('#email');
  if (await email.isVisible()) await email.fill('stripe-ci@example.com');
  await page.locator('#cardNumber').fill('4242424242424242');
  await page.locator('#cardExpiry').fill('1235');
  await page.locator('#cardCvc').fill('123');
  await page.locator('#billingName').fill('Dadeto CI');
  const postcode = page.locator('#billingPostalCode');
  if (await postcode.isVisible()) await postcode.fill('10115');
  await page.getByTestId('hosted-payment-submit-button').click();

  const statusUrl = new URL(process.env.DADETO_PURCHASE_STATUS_URL!);
  statusUrl.searchParams.set('session_id', checkoutSessionId);
  async function status() {
    const response = await request.get(statusUrl.href, { headers });
    return response.ok() ? response.json() : { status: response.status() };
  }

  await expect
    .poll(async () => (await status()).status, { timeout: 75_000 })
    .toBe('paid');
  const paid = await status();
  expect(paid.creditsIssued).toBeGreaterThan(0);
  expect(paid.credit).toBe(paid.creditsIssued);

  const refund = await request.post(process.env.DADETO_BILLING_URL!, {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: { purchaseId: paid.purchaseId },
  });
  expect([200, 201, 202]).toContain(refund.status());
  await expect
    .poll(async () => (await status()).status, { timeout: 75_000 })
    .toBe('refunded');
  const balance = await request.get(
    new URL(
      '/api-keys/c80f1641-8d33-4930-bdc7-f5a73f1bdf39/credit',
      process.env.API_BASE_URL!
    ).href
  );
  expect(balance.status()).toBe(200);
  await expect(balance.json()).resolves.toEqual({ credit: 0 });
});

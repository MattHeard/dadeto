import { createHmac, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { createFirebaseTenantIdToken } from './get-author-uuid-v2-auth.js';

test.use({ screenshot: 'off', trace: 'off', video: 'off' });

function createBillingTestToken(uid = 'dadeto-gcp-test-real-stripe') {
  return createFirebaseTenantIdToken({
    apiKey: process.env.FIREBASE_API_KEY!,
    projectId: process.env.FIREBASE_PROJECT_ID!,
    tenantId: process.env.GET_AUTHOR_UUID_V2_TENANT_ID!,
    signerServiceAccount:
      process.env.GET_AUTHOR_UUID_V2_TEST_SIGNER_SERVICE_ACCOUNT!,
    uid,
  });
}

test('purchase status authenticates a temporary Firebase tenant token', async ({
  request,
}) => {
  const url = new URL(process.env.DADETO_PURCHASE_STATUS_URL!);
  url.searchParams.set('session_id', 'cs_test_missing_fixture');
  const token = await createBillingTestToken();
  const response = await request.get(url.href, {
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': randomUUID() },
  });
  expect(response.status()).toBe(404);
  await expect(response.json()).resolves.toEqual({
    error: 'purchase_not_found',
  });
});

test('the public package quote can be retried under one key', async ({ request }) => {
  test.skip(process.env.STRIPE_REAL_E2E !== 'true', 'Uses the funded offer fixture');
  const headers = { 'Idempotency-Key': '1cae1232-c848-408d-80ce-5337c6077bc1' };
  for (let retry = 0; retry < 2; retry++) {
    const offers = await request.get(process.env.DADETO_BILLING_URL!, { headers });
    expect(offers.status()).toBe(200);
    expect((await offers.json()).packages.length).toBeGreaterThan(0);
  }
});

test('beta billing pages load and retain the originating site', async ({
  page,
}) => {
  test.skip(
    process.env.STRIPE_REAL_E2E !== 'true',
    'Uses the deployed Stripe test offer'
  );

  await page.goto('/billing/');
  await expect(page).toHaveURL(url => url.pathname === '/');
  const dendriteBuyLink = page
    .getByRole('navigation', { name: 'Primary' })
    .getByRole('link', { name: 'Credits', exact: true });
  await expect(dendriteBuyLink).toBeHidden();
  await page.goto('/?beta');
  await dendriteBuyLink.click();
  await expect(page).toHaveURL(
    url =>
      url.pathname === '/billing/' &&
      url.searchParams.has('beta') &&
      url.searchParams.get('from') === 'dendrite'
  );

  for (const [site, expectedReturn] of [
    ['mattheard', 'https://mattheard.net/?beta'],
    ['dendrite', '/?beta'],
  ]) {
    await page.goto(`/billing/?beta&from=${site}`);
    await expect(
      page.getByRole('button', { name: /Buy \$10\.00/ })
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /^Back to / })).toHaveAttribute(
      'href',
      expectedReturn
    );

    await page.goto('/billing/success/?beta');
    await expect(
      page.getByText('This confirmation link is missing its session.')
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /^Back to / })).toHaveAttribute(
      'href',
      expectedReturn
    );
  }
});

async function startHostedCheckout(
  page: Page,
  token: string,
  site: 'mattheard' | 'dendrite'
) {
  const billingOrigin = new URL(
    process.env.PLAYWRIGHT_BASE_URL ?? process.env.BASE_URL!
  ).origin;
  await page.addInitScript(
    ({ billingOrigin, token, attemptId }) => {
      if (location.origin !== billingOrigin) return;
      sessionStorage.setItem('id_token', token);
      // The isolated cloud proxy is served over HTTP.
      if (!crypto.randomUUID) {
        Object.defineProperty(crypto, 'randomUUID', { value: () => attemptId });
      }
    },
    { billingOrigin, token, attemptId: randomUUID() }
  );
  await page.goto(`/billing/?beta&from=${site}`);
  let body: Record<string, any> = {};
  await page.route(/-create-checkout-session$/, async route => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    const response = await route.fetch({ maxRedirects: 0 });
    // Read the real response before navigation discards Chromium's body buffer.
    body = await response.json().catch(() => ({}));
    await route.fulfill({ response });
  });
  const [checkout] = await Promise.all([
    page.waitForResponse(
      response =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname.endsWith('-create-checkout-session')
    ),
    page.getByRole('button', { name: /Buy \$10\.00/ }).click(),
  ]);
  if (checkout.status() !== 201) {
    const errorCode = body.error?.code ?? body.error;
    const code = /^[a-z_]{1,64}$/.test(errorCode) ? errorCode : 'unknown';
    throw new Error(
      `Dadeto checkout returned HTTP ${checkout.status()} (${code}).`
    );
  }
  const { checkoutSessionId, url } = body;
  expect(checkoutSessionId).toMatch(/^cs_test_/);
  expect(new URL(url).origin).toBe('https://checkout.stripe.com');

  await page.waitForURL(
    target => target.origin === 'https://checkout.stripe.com'
  );
  return { billingOrigin, checkoutSessionId };
}

function testBalanceUrl() {
  return new URL(
    '/api-keys/c80f1641-8d33-4930-bdc7-f5a73f1bdf39/credit',
    process.env.API_BASE_URL!
  ).href;
}

test('returning from Stripe to Dendrite without paying adds no credits', async ({
  page,
  request,
}) => {
  test.skip(
    process.env.STRIPE_REAL_E2E !== 'true',
    'Uses an isolated Stripe sandbox'
  );
  test.setTimeout(75_000);
  const token = await createBillingTestToken('dadeto-first-checkout');
  const customerBalance = async () => {
    const url = new URL(process.env.DADETO_BILLING_URL!);
    url.searchParams.set('overview', '1');
    const response = await request.get(url.href, {
      headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': randomUUID() },
    });
    expect(response.status()).toBe(200);
    return (await response.json()).summary.credit;
  };
  expect(await customerBalance()).toBeNull();
  const { billingOrigin, checkoutSessionId } = await startHostedCheckout(
    page,
    token,
    'dendrite'
  );
  const returnToBilling = page
    .locator(
      'a[data-testid="back-link"], a.Header-businessLink, a[href*="/billing/?beta"]'
    )
    .first();
  await returnToBilling.click();
  await expect(page).toHaveURL(
    url =>
      url.origin === billingOrigin &&
      url.pathname.replace(/\/$/, '') === '/billing' &&
      url.searchParams.has('beta')
  );
  await expect(
    page.getByRole('link', { name: 'Back to Dendrite Stories' })
  ).toHaveAttribute('href', '/?beta');
  const statusUrl = new URL(process.env.DADETO_PURCHASE_STATUS_URL!);
  statusUrl.searchParams.set('session_id', checkoutSessionId);
  const status = await request.get(statusUrl.href, {
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': randomUUID() },
  });
  expect(status.status()).toBe(200);
  expect((await status.json()).status).toBe('pending');
  expect(await customerBalance()).toBe(0);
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

  const { billingOrigin, checkoutSessionId } = await startHostedCheckout(
    page,
    token,
    'mattheard'
  );
  const cardField = (frame: ReturnType<typeof page.mainFrame>) =>
    frame
      .locator('input[autocomplete="cc-number"], input[name="cardNumber"]')
      .or(frame.getByRole('textbox', { name: /card number/i }))
      .first();
  async function findPaymentFrame() {
    for (const frame of page.frames()) {
      if (
        await cardField(frame)
          .isVisible()
          .catch(() => false)
      )
        return frame;
    }
  }
  await expect
    .poll(
      async () => {
        if (await findPaymentFrame()) return true;
        for (const frame of page.frames()) {
          const cardChoice = frame
            .getByRole('radio', { name: 'Card', exact: true })
            .or(frame.getByRole('button', { name: 'Card', exact: true }))
            .first();
          if (await cardChoice.isVisible().catch(() => false)) {
            await cardChoice.click({ timeout: 1_000 }).catch(() => {});
            break;
          }
        }
        return false;
      },
      { timeout: 45_000, message: 'Stripe exposes a card payment input' }
    )
    .toBe(true);
  const payment = (await findPaymentFrame())!;
  const email = payment.getByRole('textbox', { name: 'Email', exact: true });
  if (await email.isVisible()) await email.fill('stripe-ci@example.com');
  await cardField(payment).fill('4242424242424242');
  await payment
    .getByRole('textbox', { name: 'Expiration (MM/YY)' })
    .fill('1235');
  await payment.getByRole('textbox', { name: 'Security code' }).fill('123');
  await payment
    .getByRole('textbox', { name: 'Name on card' })
    .fill('Dadeto CI');
  const postcode = payment.getByRole('textbox', { name: /ZIP|postal code/i });
  if (await postcode.isVisible()) await postcode.fill('10115');
  // Hosted Checkout may split the currency and digits across elements.
  const tenDollars =
    /(?:(?<![A-Z])(?:US\$|USD|\$)\s*10(?:[.,]00)?(?![\d.,])|(?<![\d.,])10(?:[.,]00)?\s*(?:US\$|USD|\$)(?![A-Z]))/;
  await expect
    .poll(
      async () => {
        for (const frame of page.frames()) {
          if (frame !== page.mainFrame()) {
            const visible = await frame.frameElement()
              .then(element => element.isVisible())
              .catch(() => false);
            if (!visible) continue;
          }
          const visibleText = await frame.locator('body').innerText({ timeout: 500 }).catch(() => '');
          if (tenDollars.test(visibleText)) return true;
        }
        return false;
      },
      { timeout: 15_000, message: 'Stripe displays the $10 credit package price' }
    )
    .toBe(true);
  await payment.getByRole('button', { name: 'Pay', exact: true }).click();
  await page.waitForURL(
    returnUrl =>
      returnUrl.origin === billingOrigin &&
      returnUrl.pathname.replace(/\/$/, '') === '/billing/success' &&
      returnUrl.searchParams.has('beta') &&
      returnUrl.searchParams.get('session_id') === checkoutSessionId,
    { timeout: 75_000 }
  );

  const statusUrl = new URL(process.env.DADETO_PURCHASE_STATUS_URL!);
  statusUrl.searchParams.set('session_id', checkoutSessionId);
  async function status() {
    const response = await request.get(statusUrl.href, { headers: { ...headers, 'Idempotency-Key': randomUUID() } });
    return response.ok() ? response.json() : { status: response.status() };
  }

  await expect
    .poll(async () => (await status()).status, { timeout: 75_000 })
    .toBe('paid');
  const retry = page.getByRole('button', { name: /Check again/ });
  await expect(page.getByText('Payment confirmed and credits issued.').or(retry)).toBeVisible();
  if (await retry.isVisible()) await retry.click();
  await expect(
    page.getByText('Payment confirmed and credits issued.')
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Back to mattheard.net' })
  ).toHaveAttribute('href', 'https://mattheard.net/?beta');
  const paid = await status();
  expect(paid.creditsIssued).toBe(10_000_000);
  // Confirmation and polling each reserve 14 credits once paid.
  expect(paid.credit).toBeGreaterThan(0);
  expect(paid.credit).toBeLessThan(paid.creditsIssued);
  expect((paid.creditsIssued - paid.credit) % 14).toBe(0);

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error('Missing isolated sandbox webhook secret.');
  const payload = JSON.stringify({
    id: `evt_beta_duplicate_${randomUUID()}`,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: checkoutSessionId,
        payment_status: 'paid',
        metadata: { purchase_id: paid.purchaseId },
      },
    },
  });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`)
    .digest('hex');
  const duplicate = await request.post(process.env.PAYMENT_WEBHOOK_URL!, {
    data: payload,
    headers: {
      'content-type': 'application/json',
      'stripe-signature': `t=${timestamp},v1=${signature}`,
    },
  });
  expect(duplicate.status()).toBe(200);
  await expect(duplicate.json()).resolves.toMatchObject({ duplicate: true });
  const afterDuplicate = await status();
  expect(afterDuplicate.credit).toBe(paid.credit - 14);

  const lookup = await request.get(process.env.GET_AUTHOR_UUID_V2_URL!, {
    headers: { ...headers, 'Idempotency-Key': 'stripe-funded-paid-profile' },
  });
  expect(lookup.status()).toBe(200);
  expect((await lookup.json()).uuid).toEqual(expect.any(String));
  const afterProfile = await status();
  expect(afterProfile.credit).toBe(afterDuplicate.credit - 46 - 14);

  const submission = {
    submissionKey: 'aa70b70f-dcce-4a14-9f4d-ee62f9a43c45',
    page: '1',
    content: 'Funded page after isolated Stripe Checkout',
    author: 'GCP Stripe test',
  };
  const submit = () =>
    request.post(process.env.DENDRITE_PAGE_SUBMISSION_URL!, {
      headers,
      data: submission,
    });
  const first = await submit();
  expect(first.status()).toBe(201);
  const firstId = (await first.json()).id;
  const repeated = await submit();
  expect(repeated.status()).toBe(201);
  expect((await repeated.json()).id).toBe(firstId);
  expect((await status()).credit).toBe(afterProfile.credit - 400 - 14);

  const rejected = await request.post(process.env.DADETO_BILLING_URL!);
  expect(rejected.status()).toBe(405);
  const refund = await request.post(process.env.DADETO_REFUNDS_URL!, {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: { purchaseId: paid.purchaseId },
  });
  expect([200, 201, 202]).toContain(refund.status());
  // The pending lot must survive billable status checks before webhook arrival.
  await expect
    .poll(async () => (await status()).status, { timeout: 75_000 })
    .toBe('partially_refunded');
  const balance = await request.get(testBalanceUrl());
  expect(balance.status()).toBe(200);
  await expect(balance.json()).resolves.toEqual({ credit: 0 });
});

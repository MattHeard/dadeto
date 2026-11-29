import { reserveStripeSandbox } from './stripe-sandbox-quota.js';

const { STRIPE_APP_SANDBOX_KEY, STRIPE_SANDBOX_TEST_EMAIL, GITHUB_RUN_ID } =
  process.env;

if (!STRIPE_APP_SANDBOX_KEY?.startsWith('sk_test_')) {
  throw new Error('Configure the Stripe App managed sandbox test key.');
}
if (!STRIPE_SANDBOX_TEST_EMAIL || !/^\d+$/.test(GITHUB_RUN_ID ?? '')) {
  throw new Error('A test email and GitHub run ID are required.');
}

reserveStripeSandbox(GITHUB_RUN_ID);

const response = await fetch(
  'https://api.stripe.com/v2/core/claimable_sandboxes',
  {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${STRIPE_APP_SANDBOX_KEY}`,
      'Content-Type': 'application/json',
      'Stripe-Version': '2026-11-18.endive',
      'Idempotency-Key': `dadeto-sandbox-probe-${GITHUB_RUN_ID}`,
    },
    body: JSON.stringify({
      channel: 'testing',
      enable_mcp_access: false,
      onboarding_link_details: { refresh_url: 'https://mattheard.net/' },
      prefill: {
        email: STRIPE_SANDBOX_TEST_EMAIL,
        name: `Dadeto CI probe ${GITHUB_RUN_ID}`,
        country: 'DE',
      },
    }),
    signal: AbortSignal.timeout(30_000),
  }
);

if (!response.ok) {
  const details = await response.json().catch(() => ({}));
  const code = details.error?.code ?? '';
  const safeCode = /^claimable_sandbox_[a-z_]+$/.test(code) ? ` (${code})` : '';
  throw new Error(
    `Stripe sandbox provisioning returned HTTP ${response.status}${safeCode}.`
  );
}

const sandbox = await response.json();
const key = sandbox.sandbox_details?.api_keys?.secret?.secret_key?.token;
if (
  sandbox.livemode !== false ||
  sandbox.status !== 'unclaimed' ||
  !key?.startsWith('sk_test_')
) {
  throw new Error(
    'Stripe did not return an unclaimed sandbox with a test key.'
  );
}

const checkout = await fetch(
  'https://api.stripe.com/v1/checkout/sessions?limit=1',
  {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(30_000),
  }
);
if (!checkout.ok || (await checkout.json()).data?.length !== 0) {
  throw new Error(
    'The provisioned test key could not read an empty Checkout Session list.'
  );
}
console.log(
  'Stripe provisioned a fresh sandbox and its key passed a Checkout API read.'
);

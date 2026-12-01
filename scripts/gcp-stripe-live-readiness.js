const key = process.env.STRIPE_SECRET_KEY;
let outcome = 'missing_or_non_live_key';
let httpStatus = null;
let account;

if (key?.startsWith('sk_live_') || key?.startsWith('rk_live_')) {
  outcome = 'request_failed';
  try {
    const response = await fetch('https://api.stripe.com/v1/account', {
      headers: { Authorization: `Bearer ${key}` },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    httpStatus = response.status;
    outcome = 'http_error';
    if (response.ok) {
      outcome = 'invalid_account_response';
      account = await response.json();
      if (typeof account?.id === 'string') outcome = 'account_received';
    }
  } catch {
    // Stripe responses and exception messages can contain sensitive data.
  }
}

const expectedAccount = account?.id === 'acct_1U9HlaCiGIRbTbKP';
const chargesEnabled = account?.charges_enabled === true;
console.log(
  JSON.stringify({ outcome, httpStatus, expectedAccount, chargesEnabled })
);
process.exitCode = expectedAccount && chargesEnabled ? 0 : 1;

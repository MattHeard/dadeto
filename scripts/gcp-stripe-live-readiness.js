const key = process.env.STRIPE_SECRET_KEY;
let outcome = 'missing_or_non_live_key';
let httpStatus = null;
let stripeRequestId = null;
let stripeErrorCode = null;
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
    const requestId = response.headers.get('request-id');
    if (/^req_[a-zA-Z0-9]{1,80}$/.test(requestId)) stripeRequestId = requestId;
    outcome = 'http_error';
    if (response.ok) {
      outcome = 'invalid_account_response';
      account = await response.json();
      if (typeof account?.id === 'string') outcome = 'account_received';
    } else {
      const { error } = await response.json();
      const code = error?.code;
      if (
        /^[a-z][a-z0-9_]{0,79}$/.test(code ?? '') &&
        !/^(?:sk|rk|pk|whsec)_/.test(code)
      )
        stripeErrorCode = code;
    }
  } catch {
    // Stripe responses and exception messages can contain sensitive data.
  }
}

const expectedAccount = account?.id === 'acct_1U9HlaCiGIRbTbKP';
const chargesEnabled = account?.charges_enabled === true;
console.log(
  JSON.stringify({
    outcome,
    httpStatus,
    stripeRequestId,
    stripeErrorCode,
    expectedAccount,
    chargesEnabled,
  })
);
process.exitCode = expectedAccount && chargesEnabled ? 0 : 1;

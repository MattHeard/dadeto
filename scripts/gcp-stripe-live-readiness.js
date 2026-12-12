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
const requiredEvents = [
  'checkout.session.completed',
  'checkout.session.expired',
  'payment_intent.succeeded',
  'refund.created',
  'refund.updated',
  'charge.refunded',
];
let webhookStatus = 'unchecked';
if (expectedAccount && chargesEnabled && process.env.EXPECTED_WEBHOOK_URL) {
  try {
    const response = await fetch('https://api.stripe.com/v1/webhook_endpoints?limit=100', {
      headers: { Authorization: `Bearer ${key}` },
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    webhookStatus = 'http_' + response.status;
    if (response.ok) {
      const endpoints = await response.json();
      const matches = endpoints.data.filter(endpoint =>
        endpoint.livemode === true && endpoint.status === 'enabled' &&
        endpoint.url.replace(/\/$/, '') === process.env.EXPECTED_WEBHOOK_URL.replace(/\/$/, '')
      );
      webhookStatus = 'destination_mismatch';
      if (matches.length === 1 && !endpoints.has_more) {
        const events = matches[0].enabled_events;
        webhookStatus = requiredEvents.every(event => events.includes(event) || events.includes('*'))
          ? 'configured' : 'missing_events';
      }
    }
  } catch {
    webhookStatus = 'request_failed';
  }
}
console.log(
  JSON.stringify({
    outcome,
    httpStatus,
    stripeRequestId,
    stripeErrorCode,
    expectedAccount,
    chargesEnabled,
    webhookStatus,
  })
);
process.exitCode = expectedAccount && chargesEnabled ? 0 : 1;

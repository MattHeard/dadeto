const key = process.env.STRIPE_SECRET_KEY;
let account;
try {
  if (key?.startsWith('sk_live_') || key?.startsWith('rk_live_')) {
    const response = await fetch('https://api.stripe.com/v1/account', {
      headers: { Authorization: `Bearer ${key}` },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) account = await response.json();
  }
} catch {
  // Report booleans only. Provider diagnostics can contain sensitive data.
}

const expectedAccount = account?.id === 'acct_1U9HlaCiGIRbTbKP';
const chargesEnabled = account?.charges_enabled === true;
console.log(JSON.stringify({ expectedAccount, chargesEnabled }));
process.exitCode = expectedAccount && chargesEnabled ? 0 : 1;

import { createBillingController } from '/core/browser/billing/billing-core.js';
import { bindEffectBoundary } from '/browser/allow-effects.js';
import { startCheckout } from './checkout.js';
import { showOverview, billingError } from './overview.js';

const status = document.querySelector('#status');
async function load() {
  const { getBillingToken, initGoogleSignIn } = await import('/browser/googleAuth.js');
  const token = await getBillingToken();
  if (!token) {
    status.textContent =
      'Sign in with the Google account you use on Dendrite to view your balance and packages.';
    await initGoogleSignIn({ onSignIn: () => location.reload() });
    return;
  }
  const response = await fetch(
    'https://europe-west1-irien-465710.cloudfunctions.net/prod-billing-packages?overview=1',
    {
      headers: {
        Authorization: 'Bearer ' + token,
        'Idempotency-Key': crypto.randomUUID(),
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    status.textContent = billingError(response.status, body?.error);
    return;
  }
  const result = await response.json();
  status.textContent = '';
  const overview = document.querySelector('.billing-overview');
  showOverview(overview, result.summary, true);
  document.querySelector('#offers').hidden = false;
  await startCheckout(result, getBillingToken, { createBillingController, bindEffectBoundary });
}

if (!new URLSearchParams(location.search).has('beta')) location.replace('/');
else {
  document.querySelector('main').hidden = false;
  load().catch(() => {
    status.textContent = billingError();
  });
}

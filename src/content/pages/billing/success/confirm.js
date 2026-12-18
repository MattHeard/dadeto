import { getBillingToken, initGoogleSignIn } from '/browser/googleAuth.js';

const status = document.querySelector('#status');
const retry = document.querySelector('#retry');
const query = new URLSearchParams(location.search);
const session = query.get('session_id');
const messages = {
  paid: 'Payment confirmed. Your credits are available on mattheard.net and Dendrite.',
  expired: 'This checkout session expired.',
  refunded: 'This purchase was refunded.',
  partially_refunded: 'This purchase was partially refunded.',
};

async function checkPayment() {
  if (!session || !query.has('beta')) {
    status.textContent = 'Invalid confirmation link.';
    return;
  }
  const token = await getBillingToken();
  if (!token) {
    status.textContent = 'Sign in with the Google account used for this purchase.';
    await initGoogleSignIn({ onSignIn: () => location.reload() });
    return;
  }
  const url = new URL('https://europe-west1-irien-465710.cloudfunctions.net/prod-billing-purchase-status');
  url.searchParams.set('session_id', session);
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token, 'Idempotency-Key': crypto.randomUUID() },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (response.status === 402) {
    status.textContent = 'Insufficient credits to check status. Check your receipt before paying again.';
    return;
  }
  if (!response.ok) throw new Error('Status unavailable');
  const result = await response.json();
  status.textContent = messages[result.status] || 'Confirmation pending. Each additional check may cost credits.';
  retry.hidden = Boolean(messages[result.status]);
}

retry.addEventListener('click', () => location.reload());
checkPayment().catch(() => {
  status.textContent = 'Unable to confirm payment. Check your receipt before paying again. Another check may cost credits.';
  retry.hidden = false;
});

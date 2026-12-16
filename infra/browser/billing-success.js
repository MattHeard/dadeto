import { createSubmissionKey } from '../core/browser/submission-key.js';
import { loadStaticConfig } from './loadStaticConfig.js';
import { getBillingToken, initGoogleSignIn } from './googleAuth.js';

const statusElement = document.querySelector('#billing-status');
const sessionId = new URLSearchParams(location.search).get('session_id');
if (!sessionId) statusElement.textContent = 'This confirmation link is missing its session.';
else if (!(await getBillingToken())) {
  statusElement.textContent = 'Sign in to confirm your payment.';
  await initGoogleSignIn({ onSignIn: () => location.reload() });
} else {
  const readStatus = async () => {
    const config = await loadStaticConfig();
    const response = await fetch(`${config.billingPurchaseStatusUrl}?session_id=${encodeURIComponent(sessionId)}`, { headers: { 'Idempotency-Key': createSubmissionKey(), Authorization: `Bearer ${(await getBillingToken()) || ''}` } });
    if (response.status === 402) return { status: 'insufficient' };
    if (!response.ok) throw new Error('Unable to read purchase status');
    return response.json();
  };
  const retry = document.querySelector('#check-again');
  retry.addEventListener('click', () => location.reload());
  try {
    const result = await readStatus();
    if (result.status === 'paid') {
      statusElement.textContent = 'Payment confirmed and credits issued.';
      if (Number.isSafeInteger(result.credit)) {
        const balance = document.createElement('p');
        balance.textContent = 'Your balance is ' + result.credit.toLocaleString('en-US') + ' credits.';
        statusElement.after(balance);
      }
    } else if (result.status === 'expired') {
      statusElement.textContent = 'This checkout session expired.';
    } else if (result.status === 'refunded') {
      statusElement.textContent = 'This purchase was refunded.';
    } else {
      statusElement.textContent = result.status === 'insufficient'
        ? 'Insufficient credits to check status. This does not cancel payment. Check your receipt before trying again.'
        : 'Payment confirmation is pending. You can safely leave this page.';
      retry.hidden = false;
    }
  } catch {
    statusElement.textContent = 'Unable to confirm this payment right now. Check your receipt before trying again.';
    retry.hidden = false;
  }
}

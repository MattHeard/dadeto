import { getIdToken as cachedToken } from '../core/browser/browserUtilities.js';
import { createSubmissionKey } from '../core/browser/submission-key.js';
import { createBillingController } from '../core/browser/billing/billing-core.js';
import { loadStaticConfig } from './loadStaticConfig.js';
import { bindEffectBoundary, createEffectFetchFn } from '../allow-effects.js';

const getAuth = () => import('./googleAuth.js');
const getIdToken = async () => (await getAuth()).getIdToken();
const initGoogleSignIn = async options =>
  (await getAuth()).initGoogleSignIn(options);

class MissingCreditAccount extends Error {}

const status = document.querySelector('#billing-status');
const packages = document.querySelector('#billing-packages');
const controller = createBillingController({
  loadOffers: async () => {
    const token = cachedToken();
    return fetch((await loadStaticConfig()).billingPackagesUrl, {
      headers: {
        'Idempotency-Key': createSubmissionKey(),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      signal: AbortSignal.timeout(10_000),
    }).then(response => {
      if (!response.ok) throw new Error('Unable to load billing packages');
      return response.json();
    });
  },
  getFreshToken: async () => (await getIdToken()) || null,
  signIn: async () => initGoogleSignIn({}),
  createUuid: () => crypto.randomUUID(),
  bindEffectBoundary,
  postCheckout: async (permission, packageId, token, attemptId) => {
    const response = await createEffectFetchFn((input, init) =>
      fetch(input, init)
    )(permission, (await loadStaticConfig()).billingCheckoutUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': attemptId,
      },
      body: JSON.stringify({ packageId }),
    });
    if (response.status === 403 && (await response.json())?.error?.code === 'api_key_unavailable') {
      throw new MissingCreditAccount();
    }
    if (!response.ok) throw new Error('Unable to start checkout');
    return response.json();
  },
  navigate: (_permission, url) => location.assign(url),
});

try {
  const offers = await controller.loadOffers();
  if (offers.length === 0) {
    status.textContent = 'Credit purchases are currently unavailable.';
  } else if (!(await getIdToken())) {
    status.textContent = 'Sign in with Google to buy credits.';
    await initGoogleSignIn({
      onSignIn: () => { status.textContent = ''; },
    });
  } else {
    status.textContent = '';
  }
  for (const offer of offers) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dendrite-button';
    button.textContent = `Buy $${(offer.amountUsdMinor / 100).toFixed(2)} (${offer.credits.toLocaleString()} credits)`;
    button.addEventListener('click', async () => {
      button.disabled = true;
      status.textContent = 'Starting checkout…';
      try {
        await controller.startPurchase(offer.packageId);
      } catch (error) {
        if (error instanceof MissingCreditAccount) {
          status.textContent = 'This Google account has no linked credit account. Sign in with your beta account or contact support before trying again.';
          return;
        }
        status.textContent = 'Checkout could not be started. Try again.';
        button.disabled = false;
      }
    });
    packages.append(button);
  }
} catch (error) {
  status.textContent = 'Billing is temporarily unavailable.';
}

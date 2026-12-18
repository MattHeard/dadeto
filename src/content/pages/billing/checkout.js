import { showOffers } from './offers.js';

export async function startCheckout(result, getBillingToken, {
  createBillingController, bindEffectBoundary, request = fetch, page = location,
}) {
  const controller = createBillingController({
    loadOffers: async () => result,
    getFreshToken: () => getBillingToken(true),
    signIn: async () => { throw new Error('Sign in again'); },
    createUuid: () => crypto.randomUUID(),
    bindEffectBoundary,
    async postCheckout(_permission, packageId, token, attemptId) {
      const response = await request(
        'https://europe-west1-irien-465710.cloudfunctions.net/prod-create-checkout-session',
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(30000),
          headers: {
            Authorization: 'Bearer ' + token,
            'Content-Type': 'application/json',
            'Idempotency-Key': attemptId,
          },
          body: JSON.stringify({ packageId }),
        }
      );
      if (!response.ok) throw new Error('Checkout unavailable');
      return response.json();
    },
    navigate(_permission, url) {
      const target = new URL(url);
      if (target.origin !== 'https://checkout.stripe.com')
        throw new Error('Unexpected checkout destination');
      page.assign(target.href);
    },
  });
  showOffers(
    document.querySelector('#packages'),
    document.querySelector('#checkout-status'),
    await controller.loadOffers(),
    controller.startPurchase
  );
  if (page.hash === '#offers') document.querySelector('#offers').scrollIntoView();
}

import { provisionStripeAppSandbox } from './provision-stripe-app-sandbox.js';

const key = await provisionStripeAppSandbox();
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

import { checkoutOrigin } from '../../../src/cloud/create-checkout-session/checkout-origin.js';

const site = 'https://mattheard.net';
const fallback = 'https://www.dendritestories.co.nz';

it('only enables the exact Matt Heard storefront in configured production', () => {
  expect(checkoutOrigin('prod', site, fallback)).toBe(site);
  expect(checkoutOrigin('prod', site, undefined)).toBeUndefined();
  expect(checkoutOrigin('t-abcd', site, fallback)).toBe(fallback);
  for (const origin of [
    fallback,
    undefined,
    `${site}.example`,
    'http://mattheard.net',
  ]) {
    expect(checkoutOrigin('prod', origin, fallback)).toBe(fallback);
  }
});

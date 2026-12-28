/* @jest-environment jsdom */
import { jest } from '@jest/globals';
import { showOffers } from '../../src/content/pages/billing/offers.js';
import { createNavbar } from '../../src/logic/core/build/navbar.js';

it('links to billing once in beta', () => {
  document.body.innerHTML = createNavbar();
  const links = document.querySelectorAll('[data-beta-billing]');
  expect(links).toHaveLength(1);
  expect(links[0].getAttribute('href')).toBe('/billing/?beta');
  expect(links[0].style.display).toBe('none');
});

it('shows server quotes and locks all buttons until checkout can be retried', async () => {
  const root = document.createElement('section');
  const status = document.createElement('p');
  const buy = jest.fn().mockRejectedValueOnce(new Error('offline'));
  const pack = { packageId: 'usd-10', credits: 12345, amountUsdMinor: 1000 };
  showOffers(root, status, [pack, { ...pack, packageId: 'other' }], buy);
  const buttons = root.querySelectorAll('button');
  expect(buttons[0].textContent).toBe(
    'Buy 12,345 credits · US$10.00 before tax'
  );
  buttons[0].click();
  buttons[1].click();
  expect(buy).toHaveBeenCalledTimes(1);
  expect(buy).toHaveBeenCalledWith('usd-10');
  await Promise.resolve();
  expect(buttons[1].disabled).toBe(false);
  expect(status.textContent).toMatch(/try again/);
  buttons[1].click();
  expect(buy).toHaveBeenLastCalledWith('other');
  showOffers(root, status, [], buy);
  expect(root.children).toHaveLength(0);
  expect(status.textContent).toMatch(/unavailable/);
});

it('retries the same server package and key and only navigates to Stripe', async () => {
  const { startCheckout } = await import(
    '../../src/content/pages/billing/checkout.js'
  );
  const { createBillingController } = await import(
    '../../src/core/browser/billing/billing-core.js'
  );
  document.body.innerHTML =
    '<div id="packages"></div><p id="checkout-status"></p>';
  const page = { assign: jest.fn() };
  const request = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ url: 'https://checkout.stripe.com.example/' }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ url: 'https://checkout.stripe.com/pay' }),
    });
  const result = {
    packages: [
      {
        packageId: 'selected',
        currency: 'usd',
        amountUsdMinor: 1234,
        credits: 54321,
      },
    ],
  };
  const token = jest.fn(async () => 'fresh');
  await startCheckout(result, token, {
    createBillingController,
    page,
    request,
    bindEffectBoundary: fn => fn({}),
  });
  const button = document.querySelector('#packages button');
  button.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(page.assign).not.toHaveBeenCalled();
  button.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(token).toHaveBeenCalledWith(true);
  expect(request).toHaveBeenCalledTimes(2);
  const [[url, first], [, second]] = request.mock.calls;
  expect(url).toMatch(/prod-create-checkout-session$/);
  expect(first.headers.Authorization).toBe('Bearer fresh');
  expect(first.headers['Idempotency-Key']).toBeTruthy();
  expect(first.headers).toEqual(second.headers);
  expect(JSON.parse(first.body)).toEqual({ packageId: 'selected' });
  expect(page.assign).toHaveBeenCalledWith('https://checkout.stripe.com/pay');
});

/* @jest-environment jsdom */
import {
  showOverview,
  billingError,
} from '../../src/content/pages/billing/overview.js';

it('shows zero balances, the funding policy and daily prices without interpreting markup', () => {
  const root = document.createElement('section');
  showOverview(
    root,
    {
      credit: 0,
      enabled: true,
      minimumChargeCredits: 8,
      day: '2026-12-15',
      pools: { anonymous: 0, registered: 4000000, paymentMethod: 2000000 },
      prices: [
        { operationId: 'check-credit-purchase', credits: 14 },
        { operationId: 'report-story-variant', credits: 0 },
        { operationId: '<img>', credits: null },
      ],
    },
    true
  );
  expect(root.querySelector('strong').textContent).toBe('0');
  expect(root.textContent).toContain('4,000,000');
  expect(root.textContent).toContain('Positive balance');
  expect(root.textContent).toContain('Free');
  expect(root.textContent).toContain('Check a purchase');
  expect(root.querySelector('img')).toBeNull();
  showOverview(root, { minimumChargeCredits: 8, prices: [] }, false);
  expect(root.textContent).toContain('Sign in');
  expect(root.textContent).toContain('charging is off');
  expect(root.textContent).toContain('prices are unavailable');
  expect(billingError(402)).toContain('Insufficient credits');
});

it('distinguishes missing daily prices from other failures', () => {
  expect(billingError(503, 'pricing_unavailable')).toContain('Daily prices');
  expect(billingError(503)).toContain('Billing information');
});

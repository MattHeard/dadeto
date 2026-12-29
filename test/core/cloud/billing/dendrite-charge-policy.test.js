import {
  usageCharge,
  minimumChargeCredits,
} from '../../../../src/logic/core/cloud/billing/dendrite-charge-policy.js';

test('charges the full rounded price starting at eight credits', () => {
  expect(minimumChargeCredits).toBe(8);
  expect(usageCharge(7)).toEqual({ mode: 'free', credits: 0 });
  expect(usageCharge(8)).toEqual({ mode: 'per-use', credits: 8 });
  expect(usageCharge(13)).toEqual({ mode: 'per-use', credits: 13 });
});

test('distinguishes unavailable and overflowing prices from free usage', () => {
  for (const price of [null, Number.MAX_SAFE_INTEGER + 1, 7.5]) {
    expect(usageCharge(price)).toEqual({ mode: 'unpriced', credits: null });
  }
});

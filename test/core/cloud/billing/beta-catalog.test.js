import { readFileSync } from 'node:fs';
import {
  quoteCreditPackage,
  calculatePackageCredits,
} from '../../../../src/core/cloud/billing/pricing-core.js';
import { quoteUnusedCreditRefund } from '../../../../src/core/cloud/billing/floating-credit-core.js';

it('issues one million credits per USD and refunds only whole unused cents', () => {
  const catalog = JSON.parse(
    readFileSync(
      new URL('../../../../docs/beta-purchase-catalog.json', import.meta.url)
    )
  );
  const snapshot = catalog.snapshots['beta-usd-2026-12-12'];
  const offer = quoteCreditPackage(
    { id: 'usd-10', ...catalog.packages['usd-10'] },
    snapshot
  );
  expect(offer.credits).toBe(10000000);
  expect(
    quoteUnusedCreditRefund({ remainingCredits: offer.credits }, 1000, snapshot)
      .amountUsdMinor
  ).toBe(1000);
  expect(
    quoteUnusedCreditRefund(
      { remainingCredits: offer.credits - 400 },
      1000,
      snapshot
    ).amountUsdMinor
  ).toBe(999);
  expect(() =>
    calculatePackageCredits(1000, { packageCreditsPerUsd: 9 })
  ).toThrow('Invalid beta USD rate');
});

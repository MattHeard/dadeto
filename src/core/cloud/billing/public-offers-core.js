import { quoteCreditPackage } from './pricing-core.js';

/**
 * Create the public package-offer handler.
 * @param {{ listActivePackages: () => Promise<Array<{ packageId: string, active: boolean, amountUsdMinor: number }>>, getCurrentPricingSnapshot: () => Promise<{snapshotId: string, effectiveAt: string, eurPerUsdMicros: number, creditEurMicros: number, markupBps: number, operations: Record<string, {id: string, costEurMicros: number}>}|null>, billingEnabled?: boolean|(() => Promise<boolean>) }} deps Billing read boundary.
 * @returns {() => Promise<{ status: number, body: object }>} HTTP-shaped handler.
 */
export function createPublicBillingOffersHandler(deps) {
  return async () => {
    if (
      (typeof deps.billingEnabled === 'function'
        ? await deps.billingEnabled()
        : deps.billingEnabled) !== true
    )
      return { status: 200, body: { packages: [] } };
    const [packages, snapshot] = await Promise.all([
      deps.listActivePackages(),
      deps.getCurrentPricingSnapshot(),
    ]);
    if (!snapshot)
      return { status: 503, body: { error: 'billing_pricing_unavailable' } };
    return {
      status: 200,
      body: {
        packages: packages
          .filter(packageData => packageData.active === true)
          .map(packageData => {
            const quote = quoteCreditPackage(
              {
                id: packageData.packageId,
                amountUsdMinor: packageData.amountUsdMinor,
              },
              snapshot
            );
            return toPublicOffer(quote);
          }),
      },
    };
  };
}

/**
 * Convert a quote to the public offer shape.
 * @param {{ packageId: string, amountUsdMinor: number, credits: number }} quote Credit package quote.
 * @returns {{ packageId: string, currency: string, amountUsdMinor: number, credits: number }} Public offer.
 */
function toPublicOffer(quote) {
  return {
    packageId: quote.packageId,
    currency: 'usd',
    amountUsdMinor: quote.amountUsdMinor,
    credits: quote.credits,
  };
}

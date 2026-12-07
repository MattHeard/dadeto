/** @typedef {'paymentMethod'|'registered'|'anonymous'} SubsidyPool */
/** @type {Readonly<Record<SubsidyPool, SubsidyPool[]>>} */
const fundingOrder = Object.freeze({
  anonymous: ['anonymous'],
  registered: ['registered', 'anonymous'],
  paymentMethod: ['paymentMethod', 'registered', 'anonymous'],
});

/**
 * Plan an all-or-nothing draw against already validated integer balances.
 * The caller resolves the tier from trusted account data and applies the plan
 * transactionally against the same balances used to compute it.
 * @param {keyof typeof fundingOrder} tier Trusted funding eligibility.
 * @param {{paid: number, paymentMethod: number, registered: number, anonymous: number}} balances Available credits.
 * @param {{priceCredits: number, costCredits: number}} quote Pinned retail price and estimated direct cost.
 * @returns {{paidCredits: number, subsidies: Partial<Record<SubsidyPool, number>>}|null} Allocation or insufficient funds.
 */
export function planMarketingFunding(tier, balances, quote) {
  const sources = fundingOrder[tier];
  const paidCredits =
    tier === 'paymentMethod' ? Math.min(quote.priceCredits, balances.paid) : 0;
  if (paidCredits === quote.priceCredits) return { paidCredits, subsidies: {} };

  // Round up once, before distributing the direct cost across the pools.
  const price = BigInt(quote.priceCredits);
  const uncoveredCost =
    BigInt(quote.costCredits) * BigInt(quote.priceCredits - paidCredits);
  let remaining = Number((uncoveredCost + price - 1n) / price);
  /** @type {Partial<Record<SubsidyPool, number>>} */
  const subsidies = {};
  for (const source of sources) {
    const credits = Math.min(remaining, balances[source]);
    if (credits > 0) subsidies[source] = credits;
    remaining -= credits;
  }
  return remaining === 0 ? { paidCredits, subsidies } : null;
}

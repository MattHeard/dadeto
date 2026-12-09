import { minimumChargeCredits } from './dendrite-charge-policy.js';

/**
 * Quote the write intent using the immutable publication for the request day.
 * @param {any} snapshot Decoded daily publisher output.
 * @param {string} day UTC valuation date.
 * @returns {{snapshotId: string, priceCredits: number, costCredits: number}|null} Published quote, if available.
 */
export function quoteStoryPageWrite(snapshot, day) {
  if (
    snapshot?.schemaVersion !== 1 ||
    snapshot.mode !== 'shadow' ||
    snapshot.currency !== 'USD' ||
    snapshot.valuationDate !== day ||
    !/^[a-f0-9]{64}$/.test(snapshot.inputSha256) ||
    !Array.isArray(snapshot.entries)
  ) {
    return null;
  }

  const entry = snapshot.entries.find(
    (/** @type {{operationId: string}|null} */ item) =>
      item?.operationId === 'write-story-page'
  );
  const priceCredits = entry?.candidatePriceCredits;
  const costCredits = directCostCredits(entry);
  if (
    !Number.isSafeInteger(priceCredits) ||
    priceCredits < minimumChargeCredits ||
    costCredits === null
  ) {
    return null;
  }
  return {
    snapshotId: `${day}:${snapshot.inputSha256}`,
    priceCredits,
    costCredits,
  };
}

/**
 * Convert the observed mean direct cost to integer credits, rounding up once.
 * @param {any} entry Observed pricing entry.
 * @returns {number|null} Direct-cost credits or unavailable.
 */
function directCostCredits(entry) {
  const count = entry?.observed?.successfulIntents;
  const total = entry?.totalDirectCostUsd;
  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    typeof total !== 'string' ||
    !/^\d+(\.\d{1,20})?$/.test(total)
  ) {
    return null;
  }
  const [whole, fraction = ''] = total.split('.');
  const numerator = BigInt(whole + fraction) * 1_000_000n;
  const denominator = 10n ** BigInt(fraction.length) * BigInt(count);
  const credits = Number((numerator + denominator - 1n) / denominator);
  return Number.isSafeInteger(credits) ? credits : null;
}

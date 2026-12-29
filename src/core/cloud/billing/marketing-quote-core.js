import { minimumChargeCredits } from '../../../logic/core/cloud/billing/dendrite-charge-policy.js';

/** @typedef {{snapshotId: string, priceCredits: number, costCredits: number}} PublishedQuote */

/**
 * Quote the write intent for the existing shadow consumer.
 * @param {any} snapshot Decoded daily publisher output.
 * @param {string} day UTC valuation date.
 * @returns {PublishedQuote|null} Chargeable quote, if available.
 */
export function quoteStoryPageWrite(snapshot, day) {
  const decision = quoteDendriteUsage(snapshot, day, 'write-story-page');
  return decision?.mode === 'per-use' ? decision.quote : null;
}

/**
 * Distinguish an explicitly free action from an unavailable daily quote.
 * @param {any} snapshot Decoded daily publisher output.
 * @param {string} day UTC valuation date.
 * @param {string} operationId Catalog intent ID.
 * @returns {{mode: 'free', snapshotId: string}|{mode: 'per-use', quote: PublishedQuote}|null} Published decision.
 */
export function quoteDendriteUsage(snapshot, day, operationId) {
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
      item?.operationId === operationId
  );
  const priceCredits = entry?.candidatePriceCredits;
  if (!Number.isSafeInteger(priceCredits) || priceCredits < 0) return null;
  const model = entry.modeled;
  if (
    model &&
    (model.basis !== 'representative-list-rate-scenario' ||
      !/^[a-f0-9]{64}$/.test(model.sha256))
  )
    return null;
  const snapshotId = `${day}:${model ? model.sha256 : snapshot.inputSha256}`;
  if (priceCredits < minimumChargeCredits) return { mode: 'free', snapshotId };

  const costCredits = directCostCredits(entry);
  if (costCredits === null) return null;
  return { mode: 'per-use', quote: { snapshotId, priceCredits, costCredits } };
}

/**
 * Convert the observed mean direct cost to integer credits, rounding up once.
 * @param {any} entry Observed pricing entry.
 * @returns {number|null} Direct-cost credits or unavailable.
 */
function directCostCredits(entry) {
  const count = entry.modeled ? 1 : entry.observed?.successfulIntents;
  const total = entry.modeled
    ? entry.blendedDirectCostUsd
    : entry.totalDirectCostUsd;
  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    typeof total !== 'string' ||
    !/^\d+(\.\d{1,22})?$/.test(total)
  ) {
    return null;
  }
  const [whole, fraction = ''] = total.split('.');
  const numerator = BigInt(whole + fraction) * 1_000_000n;
  const denominator = 10n ** BigInt(fraction.length) * BigInt(count);
  const credits = Number((numerator + denominator - 1n) / denominator);
  return Number.isSafeInteger(credits) ? credits : null;
}

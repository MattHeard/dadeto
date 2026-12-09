import { minimumChargeCredits } from '../billing/dendrite-charge-policy.js';

/**
 * Decide whether the already rounded candidate price warrants a ledger entry.
 * @param {number|null} credits Rounded published candidate.
 * @returns {{mode: 'unpriced'|'free'|'per-use', credits: number|null}} Shadow charge decision.
 */
function usageCharge(credits) {
  if (credits === null || !Number.isSafeInteger(credits)) {
    return { mode: 'unpriced', credits: null };
  }
  return credits < minimumChargeCredits
    ? { mode: 'free', credits: 0 }
    : { mode: 'per-use', credits };
}

/**
 * Check the denominator when the observation claims complete coverage.
 * @param {any} observed Observed usage.
 * @returns {boolean} Whether the attempt count contradicts the observation.
 */
function invalidAttemptCount(observed) {
  return (
    observed.costCoverage === 'all-attempt-direct-costs' &&
    (!Number.isSafeInteger(observed.attemptedIntents) ||
      observed.attemptedIntents < Math.max(1, observed.successfulIntents))
  );
}

/**
 * Include a fully observed day even if no requests succeeded.
 * @param {any} observed Observed usage.
 * @returns {number} Minimum successful attempts.
 */
function minimumSuccessfulIntents(observed) {
  return observed.costCoverage === 'all-attempt-direct-costs' ? 0 : 1;
}

/**
 * Calculate a mean price from reconciled usage.
 * @param {any} input Validated pricing context.
 * @param {{observationDate: string, successfulIntents: number, attemptedIntents?: number, costCoverage?: string, usage: {meter: string, quantity: number}[], basis?: string, billingEvidence?: string}} observed Observed usage.
 * @param {typeof import("../../browser/cost-registry-core.js").calculateCostRegistryEntry} calculateCostRegistryEntry Cost calculator.
 * @returns {{operationId: string, [key: string]: unknown}} Observed intent price.
 */
function priceObservedIntent(input, observed, calculateCostRegistryEntry) {
  const basis = observed.basis ?? 'unspecified';
  const day = new Date(`${observed.observationDate}T00:00:00Z`);
  if (
    !['unspecified', 'partial-cdn-observation', 'reconciled-billing'].includes(
      basis
    ) ||
    Number.isNaN(Number(day)) ||
    day.toISOString().slice(0, 10) !== observed.observationDate ||
    observed.observationDate >= input.valuationDate ||
    !Number.isSafeInteger(observed.successfulIntents) ||
    observed.successfulIntents < minimumSuccessfulIntents(observed) ||
    !Array.isArray(observed.usage) ||
    observed.usage.length === 0 ||
    new Set(observed.usage.map(item => item.meter)).size !==
      observed.usage.length
  ) {
    throw new TypeError(
      'Expected reconciled measured usage and successful intents for an earlier UTC day'
    );
  }

  if (invalidAttemptCount(observed)) {
    throw new TypeError('Expected all attempts to include successful intents');
  }

  const total = calculateCostRegistryEntry({
    ...input,
    paths: [
      { pathId: 'observed-total', weightBps: 10_000, usage: observed.usage },
    ],
  });
  const [whole, fraction = ''] = total.priceBeforeRoundingUsd.split('.');
  const numerator = BigInt(whole + fraction) * 1_000_000n;
  const denominator =
    10n ** BigInt(fraction.length) *
    BigInt(Math.max(1, observed.successfulIntents));
  const credits = (numerator + denominator - 1n) / denominator;
  const priceCredits = observed.successfulIntents ? Number(credits) : null;
  return {
    operationId: input.operationId,
    valuationDate: total.valuationDate,
    currency: total.currency,
    sourceCommit: total.sourceCommit,
    markupBps: total.markupBps,
    observed: {
      observationDate: observed.observationDate,
      successfulIntents: observed.successfulIntents,
      attemptedIntents: observed.attemptedIntents,
      usage: observed.usage,
      basis,
      billingEvidence: observed.billingEvidence,
    },
    rates: total.rates,
    usageCharge: usageCharge(priceCredits),
    totalDirectCostUsd: total.blendedDirectCostUsd,
    totalPriceBeforeRoundingUsd: total.priceBeforeRoundingUsd,
    candidatePriceCredits: priceCredits,
  };
}

/**
 * Create the canonical price snapshot from the original input bytes.
 * @param {Uint8Array} inputJson UTF-8 input bytes.
 * @param {{catalog: {intents: {intentId: string}[]}, calculateCostRegistryEntry: typeof import("../../browser/cost-registry-core.js").calculateCostRegistryEntry, hashInput: (bytes: Uint8Array) => string}} dependencies Snapshot dependencies.
 * @returns {string} Serialized snapshot.
 */
export function serializeDendritePriceSnapshot(
  inputJson,
  { catalog, calculateCostRegistryEntry, hashInput }
) {
  /** @type {{valuationDate: string, rates: any, sourceCommit: string, estimates: {intentId: string, paths?: any, observed?: any}[], reconciliation?: any, markupBps?: number}} */
  const {
    valuationDate,
    rates,
    sourceCommit,
    estimates,
    reconciliation,
    markupBps = valuationDate >= '2026-12-07' ? 30_000 : 10_000,
  } = JSON.parse(new TextDecoder().decode(inputJson));

  if (!Array.isArray(estimates) || estimates.length === 0) {
    throw new TypeError('Expected at least one intent estimate');
  }
  if (
    typeof sourceCommit !== 'string' ||
    !/^[a-f0-9]{40}$/.test(sourceCommit)
  ) {
    throw new TypeError('Expected the full source commit SHA');
  }

  const remaining = new Set(catalog.intents.map(intent => intent.intentId));
  const entries = estimates.map(({ intentId, paths, observed }) => {
    if (!remaining.delete(intentId)) {
      throw new TypeError(`Unknown or duplicate intent: ${intentId}`);
    }
    if ((paths === undefined) === (observed === undefined)) {
      throw new TypeError('Provide exactly one of paths or observed');
    }
    const input = {
      operationId: intentId,
      valuationDate,
      sourceCommit,
      rates,
      markupBps,
    };
    if (observed !== undefined) {
      return priceObservedIntent(input, observed, calculateCostRegistryEntry);
    }
    const estimate = calculateCostRegistryEntry({ ...input, paths });
    return {
      ...estimate,
      usageCharge: usageCharge(estimate.candidatePriceCredits),
    };
  });
  entries.sort((first, second) =>
    first.operationId.localeCompare(second.operationId, 'en')
  );

  const effectiveFrom = new Date(`${valuationDate}T00:00:00.000Z`);
  const effectiveUntil = new Date(effectiveFrom.getTime() + 86_400_000);
  const snapshot = {
    schemaVersion: 1,
    reconciliation,
    inputSha256: hashInput(inputJson),
    mode: 'shadow',
    minimumChargeCredits,
    valuationDate,
    currency: 'USD',
    effectiveFrom: effectiveFrom.toISOString(),
    effectiveUntil: effectiveUntil.toISOString(),
    sourceCommit,
    entries,
    unpricedIntents: [...remaining].sort(),
  };
  return `${JSON.stringify(snapshot, null, 2)}\n`;
}

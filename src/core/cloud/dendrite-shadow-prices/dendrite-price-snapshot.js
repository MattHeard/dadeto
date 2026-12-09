const controlPolicy = Object.freeze({
  chargeAboveCredits: 5,
  globalQuotaAtCredits: 10,
  globalDailyBudgetCredits: 1_000_000,
  userQuotaAtCredits: 20,
  userDailyBudgetCredits: 10_000,
});

/**
 * Derive a UTC-day quota from an exact mean, using a direct-cost ceiling.
 * @param {bigint} numerator Cost numerator in credits.
 * @param {bigint} denominator Attempt count times the decimal scale.
 * @param {number} threshold Minimum expected cost to justify the quota.
 * @param {number} budget Daily direct-cost budget in credits.
 * @returns {{window: 'utc-day', maxAttempts: number}|null} Optional daily quota.
 */
function dailyQuota(numerator, denominator, threshold, budget) {
  return numerator >= BigInt(threshold) * denominator
    ? {
        window: 'utc-day',
        maxAttempts: Number((BigInt(budget) * denominator) / numerator),
      }
    : null;
}

/**
 * Compare the exact aggregate direct cost against five credits per attempt.
 * @param {any} observed Observation with explicit cost coverage.
 * @param {string} directCostUsd Aggregate cost before markup.
 * @param {number|null} priceCredits Published price for a successful action.
 * @param {boolean} userQuotaEligible Whether the action has a verified account available.
 * @returns {object} Accounting decision or missing evidence.
 */
function classifyMetering(
  observed,
  directCostUsd,
  priceCredits,
  userQuotaEligible
) {
  const count = observed.attemptedIntents;
  if (
    observed.basis !== 'reconciled-billing' ||
    observed.costCoverage !== 'all-attempt-direct-costs'
  ) {
    return { mode: 'unclassified' };
  }
  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count < observed.successfulIntents
  ) {
    throw new TypeError('Expected all attempts to include successful intents');
  }
  const [whole, fraction = ''] = directCostUsd.split('.');
  const numerator = BigInt(whole + fraction) * 1_000_000n;
  const denominator = 10n ** BigInt(fraction.length) * BigInt(count);
  const chargeable =
    numerator > BigInt(controlPolicy.chargeAboveCredits) * denominator;
  return {
    mode: chargeable ? 'per-intent' : 'aggregate',
    controls: {
      globalQuota: dailyQuota(
        numerator,
        denominator,
        controlPolicy.globalQuotaAtCredits,
        controlPolicy.globalDailyBudgetCredits
      ),
      userQuota: userQuotaEligible
        ? dailyQuota(
            numerator,
            denominator,
            controlPolicy.userQuotaAtCredits,
            controlPolicy.userDailyBudgetCredits
          )
        : null,
      userCharge:
        chargeable && priceCredits !== null
          ? {
              credits: priceCredits,
              anonymousFunding: 'marketing',
              onInsufficientFunds: 'reject',
            }
          : null,
    },
    attemptedIntents: count,
    totalDirectCostUsd: directCostUsd,
  };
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
 * @param {boolean} userQuotaEligible Whether a verified account is available.
 * @returns {{operationId: string, [key: string]: unknown}} Observed intent price.
 */
function priceObservedIntent(
  input,
  observed,
  calculateCostRegistryEntry,
  userQuotaEligible
) {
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
    metering: classifyMetering(
      observed,
      total.blendedDirectCostUsd,
      priceCredits,
      userQuotaEligible
    ),
    totalDirectCostUsd: total.blendedDirectCostUsd,
    totalPriceBeforeRoundingUsd: total.priceBeforeRoundingUsd,
    candidatePriceCredits: priceCredits,
  };
}

/**
 * Create the canonical price snapshot from the original input bytes.
 * @param {Uint8Array} inputJson UTF-8 input bytes.
 * @param {{catalog: {intents: {intentId: string, userQuotaEligible?: boolean}[]}, calculateCostRegistryEntry: typeof import("../../browser/cost-registry-core.js").calculateCostRegistryEntry, hashInput: (bytes: Uint8Array) => string}} dependencies Snapshot dependencies.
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

  const catalogById = new Map(
    catalog.intents.map(intent => [intent.intentId, intent])
  );
  const remaining = new Set(catalogById.keys());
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
    return observed === undefined
      ? calculateCostRegistryEntry({ ...input, paths })
      : priceObservedIntent(
          input,
          observed,
          calculateCostRegistryEntry,
          catalogById.get(intentId)?.userQuotaEligible === true
        );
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
    controlPolicy,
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

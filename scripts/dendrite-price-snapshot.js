import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { calculateCostRegistryEntry } from '../src/core/browser/cost-registry-core.js';

function priceObservedIntent(input, observed) {
  const {
    observationDate,
    successfulIntents,
    usage,
    basis = 'unspecified',
    billingEvidence,
  } = observed;
  const day = new Date(`${observationDate}T00:00:00Z`);
  if (
    !['unspecified', 'partial-cdn-observation', 'reconciled-billing'].includes(
      basis
    ) ||
    Number.isNaN(+day) ||
    day.toISOString().slice(0, 10) !== observationDate ||
    observationDate >= input.valuationDate ||
    !Number.isSafeInteger(successfulIntents) ||
    successfulIntents < 1 ||
    !Array.isArray(usage) ||
    usage.length === 0 ||
    new Set(usage.map(item => item.meter)).size !== usage.length
  ) {
    throw new TypeError(
      'Expected reconciled measured usage and successful intents for an earlier UTC day'
    );
  }

  const total = calculateCostRegistryEntry({
    ...input,
    paths: [{ pathId: 'observed-total', weightBps: 10_000, usage }],
  });
  const [whole, fraction = ''] = total.priceBeforeRoundingUsd.split('.');
  const numerator = BigInt(whole + fraction) * 1_000_000n;
  const denominator =
    10n ** BigInt(fraction.length) * BigInt(successfulIntents);
  const credits = (numerator + denominator - 1n) / denominator;
  return {
    operationId: input.operationId,
    valuationDate: total.valuationDate,
    currency: total.currency,
    sourceCommit: total.sourceCommit,
    markupBps: total.markupBps,
    observed: {
      observationDate,
      successfulIntents,
      usage,
      basis,
      billingEvidence,
    },
    rates: total.rates,
    totalDirectCostUsd: total.blendedDirectCostUsd,
    totalPriceBeforeRoundingUsd: total.priceBeforeRoundingUsd,
    candidatePriceCredits: Number(credits),
  };
}

export function serializeDendritePriceSnapshot(inputJson) {
  const catalog = JSON.parse(
    readFileSync(
      new URL('../docs/billing-intent-catalog.json', import.meta.url)
    )
  );
  const {
    valuationDate,
    rates,
    sourceCommit,
    estimates,
    reconciliation,
    markupBps = 10_000,
  } = JSON.parse(inputJson.toString('utf8'));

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
    return observed === undefined
      ? calculateCostRegistryEntry({ ...input, paths })
      : priceObservedIntent(input, observed);
  });
  entries.sort((first, second) =>
    first.operationId.localeCompare(second.operationId, 'en')
  );

  const effectiveFrom = new Date(`${valuationDate}T00:00:00.000Z`);
  const effectiveUntil = new Date(effectiveFrom.getTime() + 86_400_000);
  const snapshot = {
    schemaVersion: 1,
    reconciliation,
    inputSha256: createHash('sha256').update(inputJson).digest('hex'),
    mode: 'shadow',
    valuationDate,
    currency: 'USD',
    effectiveFrom: effectiveFrom.toISOString(),
    effectiveUntil: effectiveUntil.toISOString(),
    sourceCommit,
    entries,
    unpricedIntents: [...remaining].sort(),
  };
  return JSON.stringify(snapshot, null, 2) + '\n';
}

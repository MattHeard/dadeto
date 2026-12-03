import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import {
  linkSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { calculateCostRegistryEntry } from '../src/core/browser/cost-registry-core.js';

const catalog = JSON.parse(
  readFileSync(new URL('../docs/billing-intent-catalog.json', import.meta.url))
);
const inputJson = readFileSync(0);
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
if (typeof sourceCommit !== 'string' || !/^[a-f0-9]{40}$/.test(sourceCommit)) {
  throw new TypeError('Expected the full source commit SHA');
}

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
const serialized = JSON.stringify(snapshot, null, 2) + '\n';

const [historyDirectory] = process.argv.slice(2);
if (
  historyDirectory &&
  entries.some(entry => entry.observed?.basis === 'partial-cdn-observation')
) {
  throw new TypeError(
    'Partial CDN observations are available for preview only'
  );
}
if (historyDirectory?.startsWith('gs://')) {
  const snapshotUrl = `${historyDirectory.replace(/\/+$/, '')}/${valuationDate}.json`;
  const scratch = mkdtempSync(join(tmpdir(), 'dendrite-price-'));
  const tempPath = join(scratch, 'snapshot.json');
  try {
    writeFileSync(tempPath, serialized, { mode: 0o600 });
    const upload = spawnSync(
      'gcloud',
      [
        'storage',
        'cp',
        '--quiet',
        '--content-type=application/json',
        '--if-generation-match=0',
        tempPath,
        snapshotUrl,
      ],
      { encoding: 'utf8' }
    );
    if (upload.error) throw upload.error;
    if (upload.status !== 0) {
      const current = spawnSync('gcloud', ['storage', 'cat', snapshotUrl], {
        encoding: 'utf8',
      });
      if (current.status !== 0 || current.stdout !== serialized) {
        throw new Error(
          `Could not publish ${snapshotUrl}: ${upload.stderr.trim()}`
        );
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
} else if (historyDirectory) {
  const snapshotPath = join(historyDirectory, `${valuationDate}.json`);
  const scratch = mkdtempSync(join(historyDirectory, '.snapshot-'));
  const tempPath = join(scratch, 'snapshot.json');
  try {
    writeFileSync(tempPath, serialized, { mode: 0o600 });
    try {
      linkSync(tempPath, snapshotPath);
    } catch (error) {
      if (
        error.code !== 'EEXIST' ||
        readFileSync(snapshotPath, 'utf8') !== serialized
      ) {
        throw error;
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
process.stdout.write(serialized);

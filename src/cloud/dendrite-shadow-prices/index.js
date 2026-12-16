import { prepareDailyInput } from '../../core/cloud/dendrite-shadow-prices/cdn-price-input.js';
import { evidenceClient } from './evidence-client.js';
import { publishActivity, createCdnEvidenceCollector } from '../../core/cloud/dendrite-shadow-prices/collect-evidence.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { calculateCostRegistryEntry } from '../../core/browser/cost-registry-core.js';
import { serializeDendritePriceSnapshot } from '../../core/cloud/dendrite-shadow-prices/dendrite-price-snapshot.js';
import { Storage } from '@google-cloud/storage';
import { createPublisherHandle, verifyHandlerQuotes } from '../../core/cloud/dendrite-shadow-prices/publish.js';

const snapshotDependencies = {
  catalog: {
    ...JSON.parse(readFileSync(new URL('../../../docs/billing-intent-catalog.json', import.meta.url))),
    rateBook: JSON.parse(readFileSync(new URL('../../../docs/dendrite-intent-cost-rates.json', import.meta.url))),
  },
  calculateCostRegistryEntry,
  hashInput: input => createHash('sha256').update(input).digest('hex'),
};

const collectEvidence = createCdnEvidenceCollector(evidenceClient, {
  project: process.env.DENDRITE_PRICE_PROJECT,
  table: process.env.DENDRITE_PRICE_BILLING_TABLE,
  sourceCommit: process.env.DENDRITE_PRICE_SOURCE_COMMIT,
});
const handlers = snapshotDependencies.catalog.intents
  .filter(intent => intent.fundingBoundary === 'handler')
  .map(intent => intent.intentId);
const handle = createPublisherHandle({
  getBucket: () =>
    new Storage().bucket(process.env.DENDRITE_PRICE_HISTORY_BUCKET),
  prepareSnapshot(input, day) {
    const contents = serializeDendritePriceSnapshot(input, snapshotDependencies);
    return { contents, verifiedHandlers: verifyHandlerQuotes(contents, day, handlers) };
  },
  getEvidenceSource: (scheduledAt, valuationDate) => ({
    prepare: bytes =>
      prepareDailyInput(bytes, snapshotDependencies.hashInput(bytes)),
    captureActivity: bucket => publishActivity(evidenceClient, process.env.DENDRITE_PRICE_PROJECT, bucket, Date.now()),
    capture: () => collectEvidence(scheduledAt, valuationDate),
  }),
  logger: console,
});
export { handle };

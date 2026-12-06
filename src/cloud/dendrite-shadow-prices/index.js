import { GoogleAuth } from 'google-auth-library';
import { collectCdnEvidence } from './collect-evidence.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { calculateCostRegistryEntry } from '../../core/browser/cost-registry-core.js';
import { serializeDendritePriceSnapshot } from '../../core/cloud/dendrite-shadow-prices/dendrite-price-snapshot.js';
import { Storage } from '@google-cloud/storage';
import { createPublisherHandle } from '../../core/cloud/dendrite-shadow-prices/publish.js';

const snapshotDependencies = {
  catalog: JSON.parse(
    readFileSync(
      new URL('../../../docs/billing-intent-catalog.json', import.meta.url)
    )
  ),
  calculateCostRegistryEntry,
  hashInput: input => createHash('sha256').update(input).digest('hex'),
};

const auth = new GoogleAuth({
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
});
const handle = createPublisherHandle({
  getBucket: () =>
    new Storage().bucket(process.env.DENDRITE_PRICE_HISTORY_BUCKET),
  serializeSnapshot: input =>
    serializeDendritePriceSnapshot(input, snapshotDependencies),
  captureEvidence: async (scheduledAt, valuationDate) =>
    collectCdnEvidence(
      await auth.getClient(),
      {
        project: process.env.DENDRITE_PRICE_PROJECT,
        table: process.env.DENDRITE_PRICE_BILLING_TABLE,
        sourceCommit: process.env.DENDRITE_PRICE_SOURCE_COMMIT,
      },
      scheduledAt,
      valuationDate
    ),
  logger: console,
});
export { handle };

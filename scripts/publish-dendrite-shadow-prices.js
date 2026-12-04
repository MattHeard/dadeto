import { createHash } from 'node:crypto';
import { calculateCostRegistryEntry } from '../src/core/browser/cost-registry-core.js';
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
import { serializeDendritePriceSnapshot } from '../src/core/cloud/dendrite-shadow-prices/dendrite-price-snapshot.js';

const snapshotDependencies = {
  catalog: JSON.parse(
    readFileSync(
      new URL('../docs/billing-intent-catalog.json', import.meta.url)
    )
  ),
  calculateCostRegistryEntry,
  hashInput: input => createHash('sha256').update(input).digest('hex'),
};

const serialized = serializeDendritePriceSnapshot(
  readFileSync(0),
  snapshotDependencies
);
const { valuationDate, entries } = JSON.parse(serialized);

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

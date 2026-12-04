import { jest } from '@jest/globals';
import {
  nextValuationDate,
  publishDendritePrices,
} from '../../../../src/cloud/dendrite-shadow-prices/publish.js';
import { reconcileDendriteUsage } from '../../../../scripts/dendrite-price-reconciliation.js';

const valuationDate = '2026-12-05';
const usage = [{ meter: 'read', quantity: 1 }];
const input = reconcileDendriteUsage({
  valuationDate,
  sourceCommit: 'a'.repeat(40),
  rates: { read: { unitCostUsd: '0.000001' } },
  observationDate: '2026-12-03',
  billingEvidence: 'test billing export',
  billedUsage: usage,
  unallocatedUsage: [],
  intents: [{ intentId: 'access-author-profile', successfulIntents: 1, usage }],
});

/**
 * Create a bucket double with separate input and snapshot objects.
 * @param {object} [data] Dated reconciled input.
 * @returns {object} Bucket and snapshot doubles.
 */
function fakeBucket(data = input) {
  const snapshot = { save: jest.fn(), download: jest.fn() };
  const bucket = {
    file: jest.fn(path =>
      path.startsWith('inputs/')
        ? { download: async () => [Buffer.from(JSON.stringify(data))] }
        : snapshot
    ),
  };
  return { bucket, snapshot };
}

test('uses the original scheduled timestamp in UTC', () => {
  expect(nextValuationDate('2026-12-04T23:17:00Z')).toBe(valuationDate);
  expect(nextValuationDate('2026-12-05T00:17:00+01:00')).toBe(valuationDate);
  expect(() => nextValuationDate('invalid')).toThrow();
});

test('publishes the next UTC day with a create-only precondition and accepts identical replay', async () => {
  const { bucket, snapshot } = fakeBucket();
  await publishDendritePrices(bucket, valuationDate);
  expect(bucket.file.mock.calls).toEqual([
    ['inputs/2026-12-05.json'],
    ['prices/2026-12-05.json'],
  ]);
  const [[contents, options]] = snapshot.save.mock.calls;
  expect(options.preconditionOpts).toEqual({ ifGenerationMatch: 0 });
  expect(JSON.parse(contents)).toMatchObject({
    effectiveFrom: '2026-12-05T00:00:00.000Z',
    effectiveUntil: '2026-12-06T00:00:00.000Z',
    entries: [{ candidatePriceCredits: 2 }],
  });

  const conflict = Object.assign(new Error('already exists'), { code: 412 });
  snapshot.save.mockRejectedValue(conflict);
  snapshot.download.mockResolvedValueOnce([Buffer.from(contents)]);
  await expect(
    publishDendritePrices(bucket, valuationDate)
  ).resolves.toBeUndefined();
  snapshot.download.mockResolvedValueOnce([Buffer.from('different')]);
  await expect(publishDendritePrices(bucket, valuationDate)).rejects.toBe(
    conflict
  );
});

test('does not open the output when billed quantities are inconsistent', async () => {
  const { bucket } = fakeBucket({
    ...input,
    reconciliation: { ...input.reconciliation, billedUsage: [] },
  });
  await expect(publishDendritePrices(bucket, valuationDate)).rejects.toThrow(
    'Allocation exceeds billed quantity'
  );
  expect(bucket.file).toHaveBeenCalledTimes(1);
});

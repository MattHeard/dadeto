import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { calculateCostRegistryEntry } from '../../../../src/core/browser/cost-registry-core.js';
import { serializeDendritePriceSnapshot } from '../../../../src/core/cloud/dendrite-shadow-prices/dendrite-price-snapshot.js';
import { jest } from '@jest/globals';
import {
  nextValuationDate,
  createPublisherHandle,
  publishDendritePrices,
} from '../../../../src/core/cloud/dendrite-shadow-prices/publish.js';
import { reconcileDendriteUsage } from '../../../../src/core/cloud/dendrite-shadow-prices/dendrite-price-reconciliation.js';

const snapshotDependencies = {
  catalog: JSON.parse(
    readFileSync(
      new URL('../../../../docs/billing-intent-catalog.json', import.meta.url)
    )
  ),
  calculateCostRegistryEntry,
  hashInput: input => createHash('sha256').update(input).digest('hex'),
};

const serializeSnapshot = input =>
  serializeDendritePriceSnapshot(input, snapshotDependencies);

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
  await publishDendritePrices(bucket, valuationDate, serializeSnapshot);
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
    publishDendritePrices(bucket, valuationDate, serializeSnapshot)
  ).resolves.toBeUndefined();
  snapshot.download.mockResolvedValueOnce([Buffer.from('different')]);
  await expect(
    publishDendritePrices(bucket, valuationDate, serializeSnapshot)
  ).rejects.toBe(conflict);
});

test('does not open the output when billed quantities are inconsistent', async () => {
  const { bucket } = fakeBucket({
    ...input,
    reconciliation: { ...input.reconciliation, billedUsage: [] },
  });
  await expect(
    publishDendritePrices(bucket, valuationDate, serializeSnapshot)
  ).rejects.toThrow('Allocation exceeds billed quantity');
  expect(bucket.file).toHaveBeenCalledTimes(1);
});

test('validates billing evidence, unique quantities, intent counts and the remainder', () => {
  const request = {
    ...input.reconciliation,
    intents: [
      { intentId: 'access-author-profile', successfulIntents: 1, usage },
    ],
  };
  expect(() =>
    reconcileDendriteUsage({ ...request, billingEvidence: '' })
  ).toThrow();
  expect(() =>
    reconcileDendriteUsage({ ...request, billedUsage: [...usage, ...usage] })
  ).toThrow();
  expect(() =>
    reconcileDendriteUsage({
      ...request,
      intents: [{ ...request.intents[0], successfulIntents: 0 }],
    })
  ).toThrow();
  expect(() =>
    reconcileDendriteUsage({
      ...request,
      billedUsage: [{ meter: 'read', quantity: 2 }],
    })
  ).toThrow();
});

test('serializes baseline and observed estimates and rejects malformed estimates', () => {
  const [estimate] = input.estimates;
  const path = { pathId: 'normal', weightBps: 10000, usage };
  const baseline = { intentId: 'start-story', paths: [path] };
  const observed = {
    ...estimate,
    observed: { ...estimate.observed, basis: undefined },
  };
  const serialize = data =>
    serializeSnapshot(Buffer.from(JSON.stringify(data)));
  expect(
    JSON.parse(
      serialize({
        ...input,
        markupBps: 0,
        rates: { read: { unitCostUsd: '1' } },
        estimates: [baseline, observed],
      })
    ).entries
  ).toHaveLength(2);
  expect(() => serialize({ ...input, estimates: [] })).toThrow();
  expect(() => serialize({ ...input, sourceCommit: 'bad' })).toThrow();
  expect(() =>
    serialize({ ...input, estimates: [estimate, estimate] })
  ).toThrow();
  expect(() =>
    serialize({ ...input, estimates: [{ intentId: estimate.intentId }] })
  ).toThrow();
  expect(() =>
    serialize({
      ...input,
      estimates: [
        {
          ...observed,
          observed: { ...observed.observed, observationDate: valuationDate },
        },
      ],
    })
  ).toThrow();
});

test('rejects a mismatched input date and propagates non-conflict storage failures', async () => {
  const wrong = fakeBucket({ ...input, valuationDate: '2026-12-06' });
  await expect(
    publishDendritePrices(wrong.bucket, valuationDate, serializeSnapshot)
  ).rejects.toThrow('Expected dated reconciled billing evidence');
  const valid = fakeBucket();
  valid.snapshot.save.mockRejectedValue(new Error('offline'));
  await expect(
    publishDendritePrices(valid.bucket, valuationDate, serializeSnapshot)
  ).rejects.toThrow('offline');
});

test('handles scheduler requests and reports publication errors', async () => {
  const { bucket, snapshot } = fakeBucket();
  const logger = { info: jest.fn(), error: jest.fn() };
  const handle = createPublisherHandle({
    getBucket: () => bucket,
    serializeSnapshot,
    logger,
  });
  const response = {
    set: jest.fn().mockReturnThis(),
    sendStatus: jest.fn(),
    status: jest.fn().mockReturnThis(),
    end: jest.fn(),
  };
  const schedule = { method: 'POST', get: () => '2026-12-04T23:17:00Z' };
  await handle({ method: 'GET' }, response);
  expect(response.sendStatus).toHaveBeenLastCalledWith(405);
  await handle({ method: 'POST', get: () => undefined }, response);
  expect(response.sendStatus).toHaveBeenLastCalledWith(400);
  await handle(schedule, response);
  expect(response.status).toHaveBeenLastCalledWith(204);
  snapshot.save.mockRejectedValue(new Error('offline'));
  await handle(schedule, response);
  expect(response.sendStatus).toHaveBeenLastCalledWith(500);
  expect(logger.error).toHaveBeenCalled();
});

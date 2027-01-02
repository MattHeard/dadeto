import {
  buildCdnPriceInput,
  prepareDailyInput,
} from '../../../../src/core/cloud/dendrite-shadow-prices/cdn-price-input.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { calculateCostRegistryEntry } from '../../../../src/core/browser/cost-registry-core.js';
import { serializeDendritePriceSnapshot } from '../../../../src/core/cloud/dendrite-shadow-prices/dendrite-price-snapshot.js';
import { jest } from '@jest/globals';
import {
  verifyHandlerQuotes,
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
    getEvidenceSource: () => ({
      captureActivity: async () => {
        throw Error('logging unavailable');
      },
    }),
    getBucket: () => bucket,
    prepareSnapshot(bytes, day) {
      const contents = serializeSnapshot(bytes);
      const verifiedHandlers = verifyHandlerQuotes(contents, day, [
        input.estimates[0].intentId,
      ]);
      return { contents, verifiedHandlers };
    },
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
  snapshot.download.mockImplementation(async () => [
    Buffer.from(snapshot.save.mock.calls[0][0]),
  ]);
  await handle(schedule, response);
  expect(logger.info).toHaveBeenCalledWith('Dendrite shadow prices published', {
    valuationDate,
    verifiedHandlers: 1,
  });
  expect(response.status).toHaveBeenLastCalledWith(204);
  snapshot.download.mockResolvedValueOnce([Buffer.from('different')]);
  await handle(schedule, response);
  expect(response.sendStatus).toHaveBeenLastCalledWith(500);
  expect(logger.info).toHaveBeenCalledTimes(1);
  snapshot.save.mockRejectedValue(new Error('offline'));
  await handle(schedule, response);
  expect(response.sendStatus).toHaveBeenLastCalledWith(500);
  expect(logger.error).toHaveBeenCalled();
});

/**
 * @returns {object} Aggregate evidence for the three billed CDN meters.
 */
function cdnEvidence() {
  const observationDate = '2026-12-03';
  return {
    valuationDate,
    observationDate,
    sourceCommit: 'a'.repeat(40),
    cutoff: '2026-12-04T23:17:00Z',
    billing: [
      ['E505-1604-58F8', '4762-E550-B5D2', 'Lookup', 'count'],
      [
        'E505-1604-58F8',
        'transfer',
        'Networking Cloud CDN Traffic Cache Data Transfer to Europe',
        'gibibyte',
      ],
      [
        '95FF-2EF5-5EA1',
        'fill',
        'Cloud CDN Europe Intra-Region Cache Fill',
        'gibibyte',
      ],
    ].map(([serviceId, skuId, skuDescription, pricingUnit]) =>
      Object.fromEntries([
        ['service_id', serviceId],
        ['sku_id', skuId],
        ['sku_description', skuDescription],
        ['pricing_unit', pricingUnit],
        ['usage_date', observationDate],
        ['quantity', '1'],
        [
          'cost_usd_before_credits',
          pricingUnit === 'count' ? '0.000001' : '0.01',
        ],
      ])
    ),
    reader: {
      schemaVersion: 2,
      observationDate,
      unclassifiedCacheLookups: 0,
      unclassifiedServedCacheBytes: 0,
      unclassifiedBackendResponseBytesWithCacheFill: 0,
      unclassifiedCacheFillBytes: 0,
      intents: {
        'browse-story-index': {
          responses2xx: 1,
          responses304: 0,
          cacheLookups: 1,
          servedCacheBytes: 10,
          backendResponseBytesWithCacheFill: 20,
          cacheFillBytes: 5,
        },
      },
    },
  };
}

test('builds the scheduled snapshot from aggregate CDN evidence when the explicit input is absent', async () => {
  const evidence = cdnEvidence();
  const missing = Object.assign(new Error('missing input'), { code: 404 });
  const retained = Buffer.from(JSON.stringify(evidence));
  const evidenceFile = {
    download: jest
      .fn()
      .mockRejectedValueOnce(missing)
      .mockResolvedValue([retained]),
    save: jest.fn(),
  };
  const captureEvidence = jest.fn().mockResolvedValue(retained);
  const evidenceSource = {
    capture: captureEvidence,
    prepare: bytes =>
      buildCdnPriceInput(bytes, snapshotDependencies.hashInput(bytes)),
  };
  const { bucket, snapshot } = fakeBucket();
  bucket.file.mockImplementation(path => {
    if (path.startsWith('inputs/')) {
      return { download: jest.fn().mockRejectedValue(missing) };
    }
    if (path.startsWith('evidence/')) return evidenceFile;
    return snapshot;
  });
  await publishDendritePrices(
    bucket,
    valuationDate,
    serializeSnapshot,
    evidenceSource
  );
  expect(evidenceFile.save).toHaveBeenCalledWith(
    retained,
    expect.objectContaining({
      preconditionOpts: { ifGenerationMatch: 0 },
    })
  );
  expect(bucket.file.mock.calls).toEqual([
    ['inputs/2026-12-05.json'],
    ['evidence/2026-12-05.json'],
    ['prices/2026-12-05.json'],
  ]);
  await publishDendritePrices(
    bucket,
    valuationDate,
    serializeSnapshot,
    evidenceSource
  );
  expect(captureEvidence).toHaveBeenCalledTimes(1);
  expect(snapshot.save.mock.calls[0]).toEqual(snapshot.save.mock.calls[1]);
  const [[contents]] = snapshot.save.mock.calls;
  expect(JSON.parse(contents)).toMatchObject({
    mode: 'shadow',
    entries: [
      {
        operationId: 'browse-story-index',
        candidatePriceCredits: 3,
        observed: {
          usage: [
            { meter: 'cloud_cdn.cache_lookup', quantity: 1 },
            { meter: 'cloud_cdn.cache_transfer_byte', quantity: 30 },
            { meter: 'cloud_cdn.cache_fill_byte', quantity: 5 },
          ],
        },
      },
    ],
  });
});

test.each([
  [
    evidence => {
      evidence.reader.schemaVersion = 1;
    },
    'same-day reader',
  ],
  [
    evidence => {
      evidence.reader.observationDate = '2026-12-02';
    },
    'same-day reader',
  ],
  [
    evidence => {
      evidence.billing[0].quantity = '-1';
    },
    'nonnegative billing decimal',
  ],
  [
    evidence => {
      evidence.reader.unclassifiedCacheLookups = '2';
    },
    'nonnegative reader counts',
  ],
  [
    evidence => {
      Reflect.set(evidence.billing[0], 'pricing_unit', 'gibibyte');
    },
    'Unexpected billing day or unit',
  ],
  [
    evidence => {
      evidence.billing[0].quantity = '0';
    },
    'Incomplete or overallocated billing',
  ],
  [
    evidence => {
      evidence.reader.unclassifiedCacheLookups = 1;
    },
    'Incomplete or overallocated billing',
  ],
])('rejects invalid blended CDN evidence %#', (change, message) => {
  const evidence = cdnEvidence();
  change(evidence);
  expect(() =>
    buildCdnPriceInput(Buffer.from(JSON.stringify(evidence)), 'digest')
  ).toThrow(message);
});

test('keeps usage on a route with no successful intents in the unallocated remainder', () => {
  const evidence = cdnEvidence();
  evidence.billing[0].quantity = '2';
  evidence.reader.intents['read-story-contribution'] = {
    ...evidence.reader.intents['browse-story-index'],
    responses2xx: 0,
    servedCacheBytes: 0,
    backendResponseBytesWithCacheFill: 0,
    cacheFillBytes: 0,
  };
  const input = JSON.parse(
    buildCdnPriceInput(Buffer.from(JSON.stringify(evidence)), 'digest')
  );
  expect(input.estimates.map(estimate => estimate.intentId)).toEqual([
    'browse-story-index',
  ]);
  expect(input.reconciliation.unallocatedUsage).toContainEqual({
    meter: 'cloud_cdn.cache_lookup',
    quantity: 1,
  });
});

test.each([
  [403, 404, true, [undefined, 'input download']],
  [404, 403, true, [undefined, 'evidence download']],
  [404, 404, false, [undefined, 'evidence download']],
  [404, 404, true, [503, 'evidence write']],
  [404, 404, true, [412, null]],
])(
  'handles evidence storage failures and concurrent capture %#',
  async (inputCode, evidenceCode, capture, [saveCode, message]) => {
    const retained = Buffer.from(JSON.stringify(cdnEvidence()));
    const evidenceFile = {
      download: jest
        .fn()
        .mockRejectedValueOnce(
          Object.assign(new Error('evidence download'), { code: evidenceCode })
        )
        .mockResolvedValue([retained]),
      save: jest
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('evidence write'), { code: saveCode })
        ),
    };
    const { bucket, snapshot } = fakeBucket();
    bucket.file.mockImplementation(path => {
      if (path.startsWith('inputs/')) {
        return {
          download: jest
            .fn()
            .mockRejectedValue(
              Object.assign(new Error('input download'), { code: inputCode })
            ),
        };
      }
      if (path.startsWith('evidence/')) return evidenceFile;
      return snapshot;
    });
    const result = publishDendritePrices(
      bucket,
      valuationDate,
      serializeSnapshot,
      {
        capture: capture ? jest.fn().mockResolvedValue(retained) : undefined,
        prepare: bytes =>
          buildCdnPriceInput(bytes, snapshotDependencies.hashInput(bytes)),
      }
    );
    if (message) {
      await expect(result).rejects.toThrow(message);
      expect(snapshot.save).not.toHaveBeenCalled();
    } else {
      await expect(result).resolves.toBeUndefined();
      expect(evidenceFile.download).toHaveBeenCalledTimes(2);
      expect(snapshot.save).toHaveBeenCalledTimes(1);
    }
  }
);

test('applies the 300 percent default starting with the December 7 UTC price window', () => {
  const historical = JSON.parse(
    serializeSnapshot(Buffer.from(JSON.stringify(input)))
  );
  const future = JSON.parse(
    serializeSnapshot(
      Buffer.from(
        JSON.stringify({
          ...input,
          valuationDate: '2026-12-07',
        })
      )
    )
  );
  expect(historical.entries[0]).toMatchObject({
    markupBps: 10_000,
    candidatePriceCredits: 2,
  });
  expect(future.entries[0]).toMatchObject({
    markupBps: 30_000,
    candidatePriceCredits: 4,
  });
});

test.each([
  ['0.0000011', 1, 'free', 0],
  ['0.000002', 1, 'free', 0],
  ['0.000003', 1, 'free', 0],
  ['0.0000061', 1, 'free', 0],
  ['0.000007', 1, 'free', 0],
  ['0.0000071', 1, 'per-use', 8],
  ['0.000008', 1, 'per-use', 8],
  ['0.000008', 0, 'unpriced', null],
])(
  'decides usage charging after rounding %s USD with %i successes',
  (unitCostUsd, successfulIntents, mode, credits) => {
    const [estimate] = input.estimates;
    const snapshot = JSON.parse(
      serializeSnapshot(
        Buffer.from(
          JSON.stringify({
            ...input,
            markupBps: 0,
            rates: { read: { unitCostUsd } },
            estimates: [
              {
                ...estimate,
                observed: {
                  ...estimate.observed,
                  successfulIntents,
                  attemptedIntents: 2,
                  costCoverage: 'all-attempt-direct-costs',
                },
              },
            ],
          })
        )
      )
    );
    expect(snapshot.minimumChargeCredits).toBe(8);
    expect(snapshot.entries[0].usageCharge).toEqual({ mode, credits });
  }
);

test('reconciles an all-failure day with complete cost evidence', () => {
  const result = reconcileDendriteUsage({
    ...input,
    ...input.reconciliation,
    intents: [
      {
        intentId: 'access-author-profile',
        successfulIntents: 0,
        attemptedIntents: 2,
        costCoverage: 'all-attempt-direct-costs',
        usage,
      },
    ],
  });
  expect(result.estimates[0].observed.attemptedIntents).toBe(2);
});

test.each([undefined, 0, 1])(
  'rejects an incomplete attempt denominator %s',
  attemptedIntents => {
    const [estimate] = input.estimates;
    expect(() =>
      serializeSnapshot(
        Buffer.from(
          JSON.stringify({
            ...input,
            estimates: [
              {
                ...estimate,
                observed: {
                  ...estimate.observed,
                  successfulIntents: 2,
                  attemptedIntents,
                  costCoverage: 'all-attempt-direct-costs',
                },
              },
            ],
          })
        )
      )
    ).toThrow('Expected all attempts');
  }
);

test('completes unobserved handler quotes without overwriting measured data', async () => {
  const { quoteDendriteUsage } = await import(
    '../../../../src/core/cloud/billing/marketing-quote-core.js'
  );
  const rateBook = JSON.parse(
    readFileSync(
      new URL(
        '../../../../docs/dendrite-intent-cost-rates.json',
        import.meta.url
      )
    )
  );
  const day = '2026-12-11';
  const bytes = Buffer.from(JSON.stringify({ ...input, valuationDate: day }));
  const publish = book =>
    JSON.parse(
      serializeDendritePriceSnapshot(bytes, {
        ...snapshotDependencies,
        catalog: { ...snapshotDependencies.catalog, rateBook: book },
      })
    );
  const snapshot = publish(rateBook);
  expect(snapshot.entries).toHaveLength(9);
  expect(snapshot.unpricedIntents).toHaveLength(8);
  expect(
    snapshot.entries.find(item => item.operationId === 'access-author-profile')
      .modeled
  ).toBeUndefined();
  for (const entry of snapshot.entries) {
    expect(quoteDendriteUsage(snapshot, day, entry.operationId)?.mode).toBe(
      entry.usageCharge.mode
    );
  }
  expect(publish(rateBook)).toEqual(snapshot);
  expect(publish({ ...rateBook, currency: 'EUR' }).entries).toHaveLength(1);
  expect(
    publish({ ...rateBook, valuationDate: '2030-01-01' }).entries
  ).toHaveLength(1);
  for (const field of ['sha256', 'basis']) {
    const bad = structuredClone(snapshot);
    const entry = bad.entries.find(item => item.modeled);
    entry.modeled[field] = 'invalid';
    expect(quoteDendriteUsage(bad, day, entry.operationId)).toBeNull();
  }
});

test('unreconciled CDN evidence leaves only independently modeled handlers', async () => {
  const evidence = cdnEvidence();
  const day = '2026-12-12';
  evidence.valuationDate = day;
  const prepare = () =>
    prepareDailyInput(Buffer.from(JSON.stringify(evidence)), 'a'.repeat(64));
  expect(JSON.parse(prepare()).estimates.length).toBeGreaterThan(0);
  evidence.reader.unclassifiedCacheLookups = 20;
  const inputBytes = prepare();
  expect(() => serializeSnapshot(inputBytes)).toThrow(
    'No eligible handler models'
  );
  const rateBook = JSON.parse(
    readFileSync(
      new URL(
        '../../../../docs/dendrite-intent-cost-rates.json',
        import.meta.url
      )
    )
  );
  const serialize = bytes =>
    serializeDendritePriceSnapshot(bytes, {
      ...snapshotDependencies,
      catalog: { ...snapshotDependencies.catalog, rateBook },
    });
  const save = jest.fn();
  const bucket = { file: () => ({ download: async () => [inputBytes], save }) };
  await publishDendritePrices(bucket, day, serialize);
  const daily = JSON.parse(save.mock.calls[0][0]);
  const handlers = snapshotDependencies.catalog.intents
    .filter(intent => intent.fundingBoundary === 'handler')
    .map(intent => intent.intentId);
  expect(verifyHandlerQuotes(save.mock.calls[0][0], day, handlers)).toBe(
    handlers.length
  );
  expect(() => verifyHandlerQuotes(save.mock.calls[0][0], day, [])).toThrow(
    'Empty'
  );
  expect(() =>
    verifyHandlerQuotes(save.mock.calls[0][0], day, ['missing'])
  ).toThrow('Unavailable');
  expect(daily.reconciliation.status).toBe('cdn-unreconciled');
  expect(daily.entries.length).toBeGreaterThan(0);
  expect(daily.entries.every(entry => entry.modeled && !entry.observed)).toBe(
    true
  );
  expect(daily.unpricedIntents).toContain('browse-story-index');
  evidence.reader.unclassifiedCacheLookups = 0;
  evidence.reader.intents = {};
  const quietDay = serialize(prepare());
  expect(verifyHandlerQuotes(quietDay, day, handlers)).toBe(handlers.length);
  expect(JSON.parse(quietDay).entries.every(entry => !entry.observed)).toBe(
    true
  );
  evidence.reader.schemaVersion = 0;
  expect(prepare).toThrow(TypeError);
});

it('backfills missing log totals without saving private events', async () => {
  const { publishActivity } = await import(
    '../../../../src/core/cloud/dendrite-shadow-prices/collect-evidence.js'
  );
  const save = jest.fn();
  const file = jest.fn(name => ({
    exists: async () => [!name.endsWith('01.json')],
    save,
  }));
  const request = jest
    .fn()
    .mockResolvedValueOnce({ data: { entries: [] } })
    .mockResolvedValueOnce({
      data: { entries: Array(2).fill({ jsonPayload: { attemptId: 'one' } }) },
    });
  await publishActivity(
    { request },
    'project',
    { file },
    Date.parse('2026-12-02')
  );
  expect(file).toHaveBeenCalledTimes(7);
  expect(JSON.parse(save.mock.calls[0][0])).toMatchObject({
    'report-story-variant': 1,
    'read-dendrite-help': 0,
  });
});

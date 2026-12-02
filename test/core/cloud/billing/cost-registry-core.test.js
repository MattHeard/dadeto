import { calculateCostRegistryEntry } from '../../../../src/core/cloud/billing/cost-registry-core.js';

const input = {
  operationId: 'get-author-uuid-v2',
  valuationDate: '2026-12-02',
  sourceCommit: 'example-source-revision',
  rates: {
    read: { unitCostUsd: '0.0000003', region: 'europe-west1' },
    write: { unitCostUsd: '0.0000009' },
    request: { unitCostUsd: '0.0000004' },
    billedMs: { unitCostUsd: '0.0000000046234' },
  },
  paths: [
    {
      pathId: 'returning-author',
      weightBps: 5000,
      usage: [
        { meter: 'read', quantity: 8 },
        { meter: 'write', quantity: 5 },
        { meter: 'request', quantity: 1 },
        { meter: 'billedMs', quantity: 100 },
      ],
    },
    {
      pathId: 'first-access',
      weightBps: 5000,
      usage: [
        { meter: 'read', quantity: 8 },
        { meter: 'write', quantity: 6 },
        { meter: 'request', quantity: 1 },
        { meter: 'billedMs', quantity: 200 },
      ],
    },
  ],
  markupBps: 10000,
};

it('reproduces the dated author UUID estimate and keeps its inputs', () => {
  const result = calculateCostRegistryEntry(input);
  expect(result).toEqual({
    ...input,
    currency: 'USD',
    paths: [
      { ...input.paths[0], directCostUsd: '0.00000776234' },
      { ...input.paths[1], directCostUsd: '0.00000912468' },
    ],
    blendedDirectCostUsd: '0.00000844351',
    allocatedOverheadUsd: null,
    priceBeforeRoundingUsd: '0.00001688702',
    candidatePriceCredits: 17,
  });
  expect(calculateCostRegistryEntry(input)).toEqual(result);
});

it('applies markup to direct cost plus overhead without rounding intermediate values', () => {
  expect(
    calculateCostRegistryEntry({
      ...input,
      allocatedOverheadUsd: '0.000001',
    })
  ).toMatchObject({
    priceBeforeRoundingUsd: '0.00001888702',
    candidatePriceCredits: 19,
  });
  expect(
    calculateCostRegistryEntry({
      ...input,
      markupBps: 0,
      paths: [{ pathId: 'empty', weightBps: 10000, usage: [] }],
    })
  ).toMatchObject({ priceBeforeRoundingUsd: '0', candidatePriceCredits: 0 });
});

it.each([
  [{ operationId: 1 }, /operation ID/],
  [{ operationId: ' ' }, /operation ID/],
  [{ valuationDate: '2026-2-2' }, /valuation date/],
  [{ valuationDate: '2026-99-02' }, /valuation date/],
  [{ valuationDate: '2026-02-29' }, /valuation date/],
  [{ markupBps: -1 }, /safe integer/],
  [{ markupBps: 0.1 }, /safe integer/],
  [{ allocatedOverheadUsd: 1 }, /decimal USD/],
  [{ allocatedOverheadUsd: '1e-8' }, /decimal USD/],
  [{ allocatedOverheadUsd: '9007199255' }, /Credit price/],
  [{ rates: {} }, /Missing rate/],
  [{ paths: [input.paths[0]] }, /sum to 10000/],
  [{ paths: [input.paths[0], input.paths[0]] }, /unique nonempty/],
  [{ paths: [{ ...input.paths[0], pathId: 0 }] }, /unique nonempty/],
  [{ paths: [{ ...input.paths[0], pathId: '' }] }, /unique nonempty/],
])('rejects invalid registry inputs %j', (override, message) => {
  expect(() => calculateCostRegistryEntry({ ...input, ...override })).toThrow(
    message
  );
});

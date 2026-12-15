import {
  quoteDendriteUsage,
  quoteStoryPageWrite,
} from '../../../../src/core/cloud/billing/marketing-quote-core.js';

const day = '2026-12-08';
const entry = {
  operationId: 'write-story-page',
  candidatePriceCredits: 9,
  totalDirectCostUsd: '0.000005000000000001',
  observed: { successfulIntents: 3 },
};
const snapshot = {
  schemaVersion: 1,
  mode: 'shadow',
  currency: 'USD',
  valuationDate: day,
  inputSha256: 'a'.repeat(64),
  entries: [entry],
};

it('pins the dated publication and rounds mean direct cost separately from sticker price', () => {
  expect(quoteStoryPageWrite(snapshot, day)).toEqual({
    snapshotId: `${day}:${snapshot.inputSha256}`,
    priceCredits: 9,
    costCredits: 2,
  });
});

it.each([
  null,
  { ...snapshot, schemaVersion: 2 },
  { ...snapshot, mode: 'live' },
  { ...snapshot, currency: 'EUR' },
  { ...snapshot, valuationDate: '2026-12-07' },
  { ...snapshot, inputSha256: '' },
  { ...snapshot, entries: null },
  { ...snapshot, entries: [{ ...entry, candidatePriceCredits: 2 }] },
  { ...snapshot, entries: [{ ...entry, operationId: 'start-story' }] },
  { ...snapshot, entries: [{ ...entry, candidatePriceCredits: -1 }] },
  { ...snapshot, entries: [{ ...entry, observed: { successfulIntents: 0 } }] },
  { ...snapshot, entries: [{ ...entry, totalDirectCostUsd: null }] },
  { ...snapshot, entries: [{ ...entry, totalDirectCostUsd: '-1' }] },
  { ...snapshot, entries: [{ ...entry, totalDirectCostUsd: '100000000000' }] },
])('skips unavailable or invalid publication data %#', input => {
  expect(quoteStoryPageWrite(input, day)).toBeNull();
});

it('reserves the exact eight-credit minimum from the published quote', () => {
  expect(
    quoteStoryPageWrite(
      {
        ...snapshot,
        entries: [{ ...entry, candidatePriceCredits: 8 }],
      },
      day
    )?.priceCredits
  ).toBe(8);
});

it('distinguishes a free published price from a missing intent', () => {
  const free = {
    ...entry,
    operationId: 'access-author-profile',
    candidatePriceCredits: 7,
    usageCharge: { mode: 'per-use', credits: 7 },
  };
  const registry = { ...snapshot, entries: [free, entry] };
  expect(quoteDendriteUsage(registry, day, 'access-author-profile')).toEqual({
    mode: 'free',
    snapshotId: `${day}:${snapshot.inputSha256}`,
  });
  expect(quoteDendriteUsage(registry, day, 'unknown')).toBeNull();
});

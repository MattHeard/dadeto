import { jest } from '@jest/globals';
import { readOverview } from '../../../src/cloud/billing/overview.js';
import { createFakeFirestore } from '../../../src/core/local/gcp-simulator/fake-firestore.js';

it('reads only the verified owner balance and returns public quote fields', async () => {
  const db = createFakeFirestore();
  await db.doc('api-key-ownership/user').set({ apiKeyUuid: 'private' });
  await db.doc('api-key-credit/private').set({ credit: 70 });
  const result = await readOverview(db, 'user', true, async valuationDate => ({
    schemaVersion: 1,
    mode: 'shadow',
    currency: 'USD',
    valuationDate,
    inputSha256: 'a'.repeat(64),
    entries: [
      { operationId: 'report-story-variant', candidatePriceCredits: 7 },
      {
        operationId: 'view-credit-packages',
        candidatePriceCredits: 14,
        totalDirectCostUsd: '0.0000035',
        observed: { successfulIntents: 1 },
      },
      { operationId: 'missing' },
    ],
  }));
  expect(result.credit).toBe(70);
  expect(result.pools).toEqual({
    anonymous: 3000000,
    registered: 4000000,
    paymentMethod: 3000000,
  });
  expect(result.prices).toEqual([
    { operationId: 'report-story-variant', credits: 0 },
    { operationId: 'view-credit-packages', credits: 14 },
    { operationId: 'missing', credits: null },
  ]);
  expect(JSON.stringify(result)).not.toContain('private');
  const unlinked = await readOverview(db, 'other', false, async () => null);
  expect(unlinked.credit).toBeNull();
});

it('does not access balances for a signed-out preview or fabricate missing prices', async () => {
  const db = { collection: jest.fn() };
  const result = await readOverview(db, '', false, async () => {
    throw new Error('unavailable');
  });
  expect(result).toMatchObject({ credit: null, pools: null, prices: [] });
  expect(db.collection).not.toHaveBeenCalled();
});

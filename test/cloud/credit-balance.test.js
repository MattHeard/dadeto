import { createFetchCredit } from '../../src/cloud/get-api-key-credit-v2/credit-reader.js';
import { parseCreditBalance } from '../../src/logic/boundary/cloud/credit-balance.js';
test('preserves finite stored balances without numeric coercion', () => {
  for (const amount of [-1.25, 0, 12])
    expect(parseCreditBalance(amount)).toBe(amount);
  for (const raw of ['12', null, undefined, NaN, Infinity, -Infinity, {}])
    expect(parseCreditBalance(raw)).toBe(0);
});

test('reads the stored field and never opens data on a missing document', async () => {
  const fetchCredit = createFetchCredit({
    collection: () => ({
      doc: uuid => ({
        get: async () => ({
          exists: uuid === 'present',
          data: () => {
            if (uuid !== 'present') throw new Error('unexpected read');
            return { credit: 42 };
          },
        }),
      }),
    }),
  });
  await expect(fetchCredit('present')).resolves.toBe(42);
  await expect(fetchCredit('absent')).resolves.toBe(0);
});

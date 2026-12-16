import { jest } from '@jest/globals';
import { createFundedRead } from '../../../../src/core/cloud/billing/funded-read.js';
import { createFakeFirestore } from '../../../../src/core/local/gcp-simulator/fake-firestore.js';

const key = 'aa70b70f-dcce-4a14-9f4d-ee62f9a43c45';
const operationId = 'open-moderation-review';
const ok = { status: 200, body: { title: 'Review' } };

/**
 * @param {number|null} price Rounded daily quote.
 * @param {string} intent Funded operation.
 * @returns {object} Isolated funding and read dependencies.
 */
function fixture(price = 8, intent = operationId) {
  const db = createFakeFirestore();
  const day = new Date().toISOString().slice(0, 10);
  const pool = db.doc(`marketing-fund-days/${day}`);
  const attempt = db.doc('dendrite-funded-usage/review');
  const readSnapshot = jest.fn(async valuationDate => ({
    schemaVersion: 1,
    mode: 'shadow',
    currency: 'USD',
    valuationDate,
    inputSha256: 'a'.repeat(64),
    entries: [
      {
        operationId: intent,
        candidatePriceCredits: price,
        totalDirectCostUsd: '0.000001',
        observed: { successfulIntents: 1 },
      },
    ],
  }));
  const store = {
    collection: name => db.collection(name),
    runTransaction: update =>
      db.runTransaction(tx =>
        update({
          get: tx.get.bind(tx),
          set: tx.set.bind(tx),
          create: tx.set.bind(tx),
        })
      ),
  };
  const run = createFundedRead(store, intent, {
    hashUsageRequest: value => (value.startsWith('[') ? 'review' : value),
    randomUUID: () => 'unused',
    readAccount: async uid => ({ accountId: uid, tier: 'registered' }),
    readSnapshot,
  });
  const read = jest.fn(async () => ok);
  return { run, pool, attempt, read, readSnapshot };
}

test('replays the same review only and pins its price', async () => {
  const { run, pool, read, readSnapshot, attempt } = fixture();
  expect(await run('a', key, read)).toEqual(ok);
  expect(await run('a', key, read)).toEqual(ok);
  expect(
    (await run('a', key, async () => ({ status: 200, body: 'changed' }))).status
  ).toBe(409);
  expect(readSnapshot).toHaveBeenCalledTimes(1);
  expect((await pool.get()).data().registered).toBe(3999992);
  expect((await attempt.get()).data().status).toBe('settled');
});

test('missing review and thrown read both release the reservation', async () => {
  for (const throws of [false, true]) {
    const { run, pool, read } = fixture();
    if (throws) read.mockRejectedValueOnce(new Error('read failed'));
    else read.mockResolvedValueOnce({ status: 404 });
    const result = run('a', key, read);
    if (throws) await expect(result).rejects.toThrow('read failed');
    else expect((await result).status).toBe(404);
    expect((await run('a', key, read)).status).toBe(409);
    expect((await pool.get()).data().registered).toBe(4000000);
  }
});

test('rejects invalid keys and exhausted funds before reading', async () => {
  const { run, pool, read } = fixture();
  await pool.set({ registered: 0, anonymous: 0, paymentMethod: 0 });
  expect((await run('a', null, read)).status).toBe(400);
  expect((await run('a', key, read)).status).toBe(402);
  expect(read).not.toHaveBeenCalled();
});

test.each([
  [2, 200],
  [7, 200],
  [null, 503],
])('does not book price %s', async (price, status) => {
  const { run, read, attempt } = fixture(price);
  expect((await run('a', key, read)).status).toBe(status);
  expect((await attempt.get()).exists).toBe(false);
});

it.each(['view-credit-packages', 'check-credit-purchase'])(
  'blocks %s when there are no paid credits and shared funding is exhausted',
  async intent => {
    const { run, pool, read } = fixture(14, intent);
    await pool.set({ anonymous: 0, registered: 0, paymentMethod: 3000000 });
    expect(await run('a', key, read)).toEqual({
      status: 402,
      body: 'insufficient_funds',
    });
    expect(read).not.toHaveBeenCalled();
    expect((await pool.get()).data().paymentMethod).toBe(3000000);
  }
);

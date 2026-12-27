import { createMarketingLedger } from '../../../../src/core/cloud/billing/marketing-ledger-core.js';

const firstDay = new Date('2026-12-08T23:59:59Z');
const nextDay = new Date('2026-12-09T00:00:00Z');
const attemptId = 'purchase-intent-1';
const account = {
  accountId: 'account-1',
  tier: 'paymentMethod',
  paidBalance: 10,
};
const quote = {
  snapshotId: 'USD-2026-12-08',
  priceCredits: 20,
  costCredits: 10,
};

/**
 * Use path-keyed documents to exercise the ledger transaction contract.
 * @param {Function} [enqueue] Transactional enqueue hook.
 * @returns {object} In-memory ledger and document state.
 */
function fixture(enqueue) {
  const values = new Map();
  const reference = path => ({
    path,
    collection: name => reference(`${path}/${name}`),
    doc: name => reference(`${path}/${name}`),
  });
  const transaction = {
    get: async ref => ({ data: () => values.get(ref.path) }),
    set: (ref, value) => values.set(ref.path, value),
    create: (ref, value) => values.set(ref.path, value),
  };
  const db = {
    ...reference(''),
    runTransaction: update => update(transaction),
  };
  return { ledger: createMarketingLedger(db, enqueue), values };
}

it('pins the quote, replays across midnight, and releases to the original day once', async () => {
  const { ledger, values } = fixture();
  values.set('/marketing-shadow-days/2026-12-08', {
    paymentMethod: 10,
    registered: 100,
    anonymous: 0,
  });
  const reserved = await ledger.reserve(attemptId, account, quote, firstDay);
  expect(reserved).toMatchObject({
    status: 'reserved',
    day: '2026-12-08',
    quote,
    allocation: { paidCredits: 10, subsidies: { paymentMethod: 10 } },
  });
  const pool = '/marketing-shadow-days/2026-12-08';
  expect(values.get(pool).paymentMethod).toBe(0);
  expect(values.get(`${pool}/paid/account-1`).used).toBe(10);
  expect(await ledger.reserve(attemptId, account, quote, nextDay)).toEqual(
    reserved
  );
  expect(await ledger.resolve(attemptId, 'released')).toMatchObject({
    status: 'released',
  });
  await ledger.resolve(attemptId, 'released');
  expect(values.get(pool).paymentMethod).toBe(10);
  expect(values.get(`${pool}/paid/account-1`).used).toBe(0);
  expect(values.has('/marketing-shadow-days/2026-12-09')).toBe(false);
});

it('settles once and accounts for earlier shadow paid draws', async () => {
  const { ledger, values } = fixture();
  values.set('/marketing-shadow-days/2026-12-08', {
    paymentMethod: 10,
    registered: 100,
    anonymous: 0,
  });
  await ledger.reserve(attemptId, account, quote, firstDay);
  await ledger.resolve(attemptId, 'settled');
  await ledger.resolve(attemptId, 'released');
  const second = await ledger.reserve('second', account, quote, firstDay);
  expect(second.allocation).toEqual({
    paidCredits: 0,
    subsidies: { registered: 20 },
  });
  expect(values.get('/marketing-shadow-days/2026-12-08').paymentMethod).toBe(0);
});

it('persists insufficient funding without debiting any balance', async () => {
  const { ledger, values } = fixture();
  const declined = await ledger.reserve(
    attemptId,
    { ...account, tier: 'anonymous' },
    { ...quote, priceCredits: 3_000_001 },
    firstDay
  );
  expect(declined).toMatchObject({ status: 'insufficient', allocation: null });
  expect(values.size).toBe(1);
  expect(await ledger.resolve(attemptId, 'released')).toEqual(declined);
  expect(await ledger.resolve('missing', 'released')).toBeUndefined();
});

it('uses the registered pool when the paid balance is zero', async () => {
  const { ledger } = fixture();
  const unpaid = { ...account, paidBalance: 0 };
  await ledger.reserve(
    attemptId,
    unpaid,
    { ...quote, priceCredits: 3_000_000 },
    firstDay
  );
  const fallback = await ledger.reserve('fallback', unpaid, quote, firstDay);
  expect(fallback.allocation).toEqual({
    paidCredits: 0,
    subsidies: { registered: 20 },
  });
});

it('stages the page enqueue with the attempt once, including on replay', async () => {
  const { ledger, values } = fixture(transaction => {
    transaction.create({ path: '/page' }, { queued: true });
  });
  const first = await ledger.reserve(attemptId, account, quote, firstDay);
  expect(values.get('/page')).toEqual({ queued: true });
  values.set('/page', { processed: true });
  expect(await ledger.reserve(attemptId, account, quote, nextDay)).toEqual(
    first
  );
  expect(values.get('/page')).toEqual({ processed: true });
});

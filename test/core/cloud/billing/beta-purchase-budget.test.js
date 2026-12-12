import { createBetaPurchaseWriter } from '../../../../src/core/cloud/billing/beta-purchase-budget.js';

it('holds five slots across customers, retries and UTC rollover until resolved', async () => {
  let day = '2026-12-10';
  const docs = new Map();
  let queue = Promise.resolve();
  const tx = {
    get: async ref => ({
      exists: docs.has(ref),
      data: () => docs.get(ref),
      readTime: { toMillis: () => 0, toDate: () => new Date(day) },
    }),
    set: (ref, value) => docs.set(ref, value),
    create: (ref, value) => docs.set(ref, value),
  };
  const db = {
    collection: name => ({ doc: id => `${name}/${id}` }),
    runTransaction: run => {
      const result = queue.then(() => run(tx));
      queue = result.catch(() => {});
      return result;
    },
  };
  const reserve = createBetaPurchaseWriter(db, true);
  const input = {
    amountUsdMinor: 1000,
    currency: 'usd',
    creditsIssued: 10000000,
  };
  const buy = id =>
    reserve({}, { ...input, purchaseId: String(id), uid: `customer-${id}` });
  await expect(buy(0)).rejects.toThrow('approval');
  docs.set('billing-controls/purchases', { enabled: true });
  await expect(buy(0)).rejects.toThrow('stale');
  docs.set('billing-controls/audit', { checkedAt: 0 });
  docs.set('billing-controls/suspension', {});
  await expect(buy(0)).rejects.toThrow('suspended');
  docs.delete('billing-controls/suspension');
  await expect(reserve({}, { ...input, currency: 'eur' })).rejects.toThrow(
    'Invalid'
  );
  await expect(reserve({}, { ...input, amountUsdMinor: 1001 })).rejects.toThrow(
    'Invalid'
  );
  const results = await Promise.allSettled([1, 2, 3, 4, 5, 6].map(buy));
  expect(results.filter(x => x.status === 'fulfilled')).toHaveLength(5);
  await expect(buy(1)).rejects.toMatchObject({
    code: 'idempotency_key_in_use',
  });
  day = '2026-12-11';
  await expect(buy(6)).rejects.toMatchObject({ code: 'purchase_limit' });
  docs.set('billing-purchases/1', {
    status: 'refunded',
    paidAt: { toDate: () => new Date('2026-12-11') },
  });
  await expect(buy(6)).rejects.toMatchObject({ code: 'purchase_limit' });
  docs.set('billing-purchases/2', { status: 'expired' });
  await buy(6);
  day = '2026-12-12';
  await buy(7);
  expect(docs.get('billing-budgets/checkout').ids).toEqual([
    '3',
    '4',
    '5',
    '6',
    '7',
  ]);
  docs.delete('billing-controls/purchases');
  await expect(
    createBetaPurchaseWriter(db, false)({}, { ...input, purchaseId: '8' })
  ).rejects.toMatchObject({ code: 'purchase_limit' });
});

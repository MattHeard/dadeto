import { jest } from '@jest/globals';
import { createFundedUsageLedger } from '../../../../src/core/cloud/billing/funded-usage-ledger.js';
import { createFakeFirestore } from '../../../../src/core/local/gcp-simulator/fake-firestore.js';

const attemptId = 'page-1';
const input = {
  operationId: 'write-story-page',
  accountId: 'account-1',
  tier: 'paymentMethod',
  quote: { snapshotId: 'first', priceCredits: 20, costCredits: 10 },
  day: '2026-12-10',
};

/**
 * Use the Firestore simulator to observe committed transactions.
 * @returns {object} Funding fixture.
 */
function fixture() {
  const db = createFakeFirestore();
  const paid = db.doc('test-balances/paid');
  const submission = db.doc('pageFormSubmissions/page-1');
  const readPaid = async transaction => {
    const { credit } = (await transaction.get(paid)).data();
    return {
      available: credit,
      stage: debit => transaction.set(paid, { credit: credit - debit }),
    };
  };
  const enqueue = jest.fn();
  const stageWork = (transaction, accepted) => {
    if (accepted) {
      transaction.create(submission, {});
      enqueue();
    }
  };
  const adapter = {
    collection: db.collection.bind(db),
    runTransaction: update =>
      db.runTransaction(tx =>
        update({
          get: tx.get.bind(tx),
          set: tx.set.bind(tx),
          create: tx.set.bind(tx),
        })
      ),
  };
  const ledger = createFundedUsageLedger(
    adapter,
    'dendrite-funded-usage',
    'marketing-fund-days'
  );
  return { db, paid, ledger, enqueue, stageWork, readPaid };
}

it('reserves and enqueues once, then restores the same paid and marketing amounts', async () => {
  const { db, paid, ledger, enqueue, stageWork, readPaid } = fixture();
  await paid.set({ credit: 10 });
  const result = await ledger.reserve(attemptId, input, readPaid, stageWork);
  expect(result.allocation).toEqual({
    paidCredits: 10,
    subsidies: { paymentMethod: 5 },
  });
  expect((await paid.get()).data().credit).toBe(0);
  expect(
    (await db.doc('marketing-fund-days/2026-12-10').get()).data().paymentMethod
  ).toBe(2_999_995);
  expect(
    await ledger.reserve(
      attemptId,
      { ...input, day: '2026-12-11' },
      readPaid,
      stageWork
    )
  ).toEqual(result);
  expect(enqueue).toHaveBeenCalledTimes(1);

  const release = jest.fn(async (transaction, attempt) => {
    const { credit } = (await transaction.get(paid)).data();
    transaction.set(paid, { credit: credit + attempt.allocation.paidCredits });
  });
  await ledger.resolve(attemptId, 'released', release);
  await ledger.resolve(attemptId, 'released', release);
  expect(release).toHaveBeenCalledTimes(1);
  expect((await paid.get()).data().credit).toBe(10);
  expect(
    (await db.doc('marketing-fund-days/2026-12-10').get()).data().paymentMethod
  ).toBe(3_000_000);
  expect((await db.doc('marketing-fund-days/2026-12-11').get()).exists).toBe(
    false
  );
});

it('declines without enqueuing or debiting if eligible funding is insufficient', async () => {
  const { db, paid, ledger, enqueue, stageWork, readPaid } = fixture();
  await paid.set({ credit: 10 });
  const pools = db.doc('marketing-fund-days/2026-12-10');
  await pools.set({ paymentMethod: 0, registered: 0, anonymous: 0 });
  expect(
    await ledger.reserve(attemptId, input, readPaid, stageWork)
  ).toMatchObject({ status: 'insufficient' });
  expect(enqueue).not.toHaveBeenCalled();
  expect((await paid.get()).data().credit).toBe(10);
});

it('settles without restoring reserved funds', async () => {
  const { paid, ledger, stageWork, readPaid } = fixture();
  await paid.set({ credit: 20 });
  await ledger.reserve(attemptId, input, readPaid, stageWork);
  const release = jest.fn();
  expect(await ledger.resolve(attemptId, 'settled', release)).toMatchObject({
    status: 'settled',
  });
  expect(release).not.toHaveBeenCalled();
  expect((await paid.get()).data().credit).toBe(0);
});

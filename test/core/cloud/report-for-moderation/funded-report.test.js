import { jest } from '@jest/globals';
import { createFundedReportWriter } from '../../../../src/core/cloud/report-for-moderation/funded-report.js';
import { createFakeFirestore } from '../../../../src/core/local/gcp-simulator/fake-firestore.js';

test('settles a priced report against its authenticated identity and rejects a duplicate before repricing', async () => {
  const db = createFakeFirestore();
  const day = new Date().toISOString().slice(0, 10);
  const readSnapshot = jest.fn(async valuationDate => ({
    schemaVersion: 1,
    mode: 'shadow',
    currency: 'USD',
    valuationDate,
    inputSha256: 'a'.repeat(64),
    entries: [
      {
        operationId: 'report-story-variant',
        candidatePriceCredits: 400,
        totalDirectCostUsd: '0.000100',
        observed: { successfulIntents: 1 },
      },
    ],
  }));
  const store = {
    collection: db.collection.bind(db),
    runTransaction: update =>
      db.runTransaction(transaction =>
        update({
          get: transaction.get.bind(transaction),
          set: transaction.set.bind(transaction),
          create: transaction.set.bind(transaction),
        })
      ),
  };
  const writer = createFundedReportWriter(store, {
    readUid: async () => 'verified-user',
    readAccount: async uid => ({ accountId: uid, tier: 'registered' }),
    readSnapshot,
    hash: () => 'report-1',
  });
  const report = {
    reporterIdentity: 'untrusted',
    variant: 'variant-1',
    createdAt: day,
  };
  await writer({}, report);
  const entry = await db.doc('moderationReports/report-1').get();
  expect(entry.data()).toMatchObject({ reporterIdentity: 'verified-user' });
  const attempt = await db.doc('dendrite-funded-usage/report-1').get();
  expect(attempt.data()).toMatchObject({
    status: 'settled',
    accountId: 'verified-user',
    allocation: { paidCredits: 0, subsidies: { registered: 100 } },
  });
  await expect(writer({}, report)).rejects.toThrow('report_exists');
  expect(readSnapshot).toHaveBeenCalledTimes(1);
});

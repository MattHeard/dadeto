import { jest } from '@jest/globals';
import { createFundedAuthorUuidHandler } from '../../../../src/core/cloud/get-author-uuid-v2/funded-author-uuid.js';
import { createFakeFirestore } from '../../../../src/core/local/gcp-simulator/fake-firestore.js';

it.each([
  { price: 2, status: 200 },
  { price: 3, status: 200 },
  { price: 3, status: 402 },
])(
  'executes author retrieval according to the daily quote %j',
  async scenario => {
    const db = createFakeFirestore();
    const day = new Date().toISOString().slice(0, 10);
    if (scenario.status === 402) {
      await db
        .doc(`marketing-fund-days/${day}`)
        .set({ anonymous: 0, registered: 0, paymentMethod: 0 });
    }
    const readSnapshot = jest.fn(async valuationDate => ({
      schemaVersion: 1,
      mode: 'shadow',
      currency: 'USD',
      valuationDate,
      inputSha256: 'a'.repeat(64),
      entries: [
        {
          operationId: 'access-author-profile',
          candidatePriceCredits: scenario.price,
          totalDirectCostUsd: '0.000001',
          observed: { successfulIntents: 1 },
        },
      ],
    }));
    const readAccount = jest.fn(async () => ({ tier: 'registered' }));
    const runtime = {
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
    const handle = createFundedAuthorUuidHandler(runtime, {
      readSnapshot,
      readAccount,
      attemptId: () => 'profile-attempt',
      randomUUID: () => 'public-author-id',
    });
    const request = { headers: { 'idempotency-key': 'attempt-key' } };
    const response = await handle({}, request, 'uid');
    expect(response.status).toBe(scenario.status);
    const author = await db.doc('authors/uid').get();
    expect(author.exists).toBe(scenario.status === 200);
    const attempt = await db.doc('dendrite-funded-usage/profile-attempt').get();
    expect(attempt.exists).toBe(scenario.price === 3);
    if (scenario.price === 3) {
      readSnapshot.mockRejectedValue(new Error('pricing offline'));
      await expect(handle({}, request, 'uid')).resolves.toEqual(response);
      expect(readSnapshot).toHaveBeenCalledTimes(1);
      expect(attempt.data().status).toBe(
        scenario.status === 200 ? 'settled' : 'insufficient'
      );
    }
  }
);

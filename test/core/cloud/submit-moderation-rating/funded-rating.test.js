import { jest } from '@jest/globals';
import { createFundedRating } from '../../../../src/core/cloud/submit-moderation-rating/funded-rating.js';
import { createFakeFirestore } from '../../../../src/core/local/gcp-simulator/fake-firestore.js';

test('settles the rating and assignment cleanup once and rejects a conflicting retry', async () => {
  const db = createFakeFirestore();
  const moderator = db.doc('moderators/fixture');
  const updateTime = { seconds: 1, nanoseconds: 0 };
  await moderator.set({ variant: 'stories/a/pages/b/variants/c' });
  const guardedUpdate = jest.fn();
  const store = {
    collection: name =>
      name === 'moderators'
        ? {
            doc: () => ({
              get: async () => {
                const snapshot = await moderator.get();
                return { updateTime, data: () => snapshot.data() };
              },
            }),
          }
        : db.collection(name),
    runTransaction: update =>
      db.runTransaction(transaction =>
        update({
          get: transaction.get.bind(transaction),
          set: transaction.set.bind(transaction),
          create: transaction.set.bind(transaction),
          update: (_reference, values, precondition) => {
            guardedUpdate(precondition);
            transaction.set(moderator, values);
          },
        })
      ),
  };
  const rating = createFundedRating(store, {
    hashUsageRequest: value =>
      value.startsWith('{') ? value : 'rating-fixture',
    randomUUID: () => 'unused',
    readAccount: async uid => ({ accountId: uid, tier: 'registered' }),
    readSnapshot: async valuationDate => ({
      schemaVersion: 1,
      mode: 'shadow',
      currency: 'USD',
      valuationDate,
      inputSha256: 'a'.repeat(64),
      entries: [
        {
          operationId: 'submit-moderation-rating',
          candidatePriceCredits: 400,
          totalDirectCostUsd: '0.000100',
          observed: { successfulIntents: 1 },
        },
      ],
    }),
    timestamp: () => 1,
    deleteField: () => null,
  });
  const key = 'aa70b70f-dcce-4a14-9f4d-ee62f9a43c45';
  await expect(rating('fixture', true, key)).resolves.toMatchObject({
    status: 201,
  });
  await expect(rating('fixture', true, key)).resolves.toMatchObject({
    status: 201,
  });
  await expect(rating('fixture', false, key)).resolves.toMatchObject({
    status: 409,
  });
  expect(guardedUpdate).toHaveBeenCalledTimes(1);
  expect(guardedUpdate).toHaveBeenCalledWith({ lastUpdateTime: updateTime });
  expect((await moderator.get()).data().variant).toBeNull();
  expect(
    (await db.doc('moderationRatings/rating-fixture').get()).data()
  ).toMatchObject({
    moderatorId: 'fixture',
    variantId: '/stories/a/pages/b/variants/c',
    isApproved: true,
  });
  expect(
    (await db.doc('dendrite-funded-usage/rating-fixture').get()).data()
  ).toMatchObject({ status: 'settled' });
});

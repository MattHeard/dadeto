import { createFundedAssignment } from '../../../../src/core/cloud/assign-moderation-job/funded-assignment.js';
import { observePageFunding } from '../../../../src/cloud/process-new-page/marketing-shadow.js';
import { createProcessNewPageHandler } from '../../../../src/core/cloud/process-new-page/process-new-page-core.js';
import {
  commitFundedUsage,
  createDendriteUsageFunding,
} from '../../../../src/core/cloud/billing/dendrite-usage-funding.js';
import { enforcePageSubmissionFunding } from '../../../../src/core/cloud/submit-new-page/enforce-funding.js';
import { createPaidUsageFunding } from '../../../../src/core/cloud/billing/billing-runtime-core.js';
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
  return { db, paid, ledger, enqueue, stageWork, readPaid, adapter };
}

it('reserves and enqueues once, then restores the same paid and marketing amounts', async () => {
  const { db, paid, ledger, enqueue, stageWork, readPaid } = fixture();
  await db.doc('marketing-fund-days/2026-12-10').set({
    paymentMethod: 10,
    registered: 0,
    anonymous: 0,
  });
  await paid.set({ credit: 10 });
  const result = await ledger.reserve(attemptId, input, readPaid, stageWork);
  expect(result.allocation).toEqual({
    paidCredits: 10,
    subsidies: { paymentMethod: 10 },
  });
  expect((await paid.get()).data().credit).toBe(0);
  expect(
    (await db.doc('marketing-fund-days/2026-12-10').get()).data().paymentMethod
  ).toBe(0);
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
  ).toBe(10);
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

it('settles without crediting back reserved funds', async () => {
  const { paid, ledger, stageWork, readPaid } = fixture();
  await paid.set({ credit: 20 });
  await ledger.reserve(attemptId, input, readPaid, stageWork);
  const release = jest.fn();
  expect(await ledger.resolve(attemptId, 'settled', release)).toMatchObject({
    status: 'settled',
  });
  expect(release).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    'settled'
  );
  expect((await paid.get()).data().credit).toBe(20);
});

it.each(['settled', 'released'])(
  'atomically resolves real paid lots as %s',
  async outcome => {
    const { db, ledger } = fixture();
    await db.doc('marketing-fund-days/' + input.day).set({
      paymentMethod: 10,
      registered: 0,
      anonymous: 0,
    });
    const billingIdentity = {
      uuid: 'buyer',
      eventId: 'mixed-page-reserve',
      operationType: 'write-story-page',
      operationAttemptId: attemptId,
    };
    const balance = db.doc('api-key-credit/buyer');
    const lot = balance.collection('lots').doc('purchase-1');
    await balance.set({ credit: 10 });
    await lot.set({
      purchaseId: 'purchase-1',
      issuedCredits: 10,
      remainingCredits: 10,
      createdAt: '2026-12-10T00:00:00.000Z',
      refundable: true,
    });
    const paid = createPaidUsageFunding(db);
    const decision = await ledger.reserve(
      attemptId,
      input,
      transaction =>
        paid.prepare(transaction, { ...billingIdentity, snapshotId: 'first' }),
      jest.fn()
    );
    expect(decision.allocation).toEqual({
      paidCredits: 10,
      subsidies: { paymentMethod: 10 },
    });
    expect((await lot.get()).data().remainingCredits).toBe(0);
    const finish = (transaction, _attempt, status) =>
      paid.resolve(transaction, {
        ...billingIdentity,
        eventId: 'mixed-page-resolve',
        outcome: status === 'settled' ? 'success' : 'failure',
      });
    await ledger.resolve(attemptId, outcome, finish);
    await ledger.resolve(attemptId, outcome, finish);
    const remaining = outcome === 'settled' ? 0 : 10;
    expect((await lot.get()).data().remainingCredits).toBe(remaining);
    expect((await balance.get()).data().credit).toBe(remaining);
  }
);

it.each([
  { price: 7, saved: true, queued: false },
  { price: 8, saved: false, queued: true },
  { price: 8, exhausted: true, error: 'insufficient_funds' },
  { price: null, error: 'pricing_unavailable' },
])('enforces the published page funding decision for %j', async scenario => {
  const { db, adapter } = fixture();
  const day = new Date().toISOString().slice(0, 10);
  if (scenario.exhausted) {
    await db
      .doc(`marketing-fund-days/${day}`)
      .set({ anonymous: 0, registered: 0, paymentMethod: 0 });
  }
  const save = jest.fn();
  const readSnapshot = jest.fn(async valuationDate => ({
    schemaVersion: 1,
    mode: 'shadow',
    currency: 'USD',
    valuationDate,
    inputSha256: 'a'.repeat(64),
    entries: [
      {
        operationId: 'write-story-page',
        candidatePriceCredits: scenario.price,
        totalDirectCostUsd: '0.000002',
        observed: { successfulIntents: 1 },
      },
    ],
  }));
  const readAccount = jest.fn(async () => ({
    accountId: 'anonymous',
    tier: 'anonymous',
  }));
  const submit = enforcePageSubmissionFunding(save, readSnapshot, readAccount);
  const data = {
    authorId: null,
    ...(scenario.price === 8 && { requestFingerprint: 'original' }),
  };
  const result = submit({}, adapter, attemptId, data);
  if (scenario.error) {
    await expect(result).rejects.toThrow(scenario.error);
  } else {
    await result;
  }
  if (scenario.queued) {
    readSnapshot.mockRejectedValue(new Error('pricing unavailable'));
    await expect(submit({}, adapter, attemptId, data)).resolves.toBeUndefined();
    await expect(
      submit({}, adapter, attemptId, {
        ...data,
        requestFingerprint: 'changed',
      })
    ).rejects.toThrow('idempotency_key_conflict');
    expect(readSnapshot).toHaveBeenCalledTimes(1);
    expect(readAccount).toHaveBeenCalledTimes(1);
  }
  expect(save).toHaveBeenCalledTimes(scenario.saved ? 1 : 0);
  const submission = await db.doc(`pageFormSubmissions/${attemptId}`).get();
  expect(submission.exists).toBe(Boolean(scenario.queued));
  const attempt = await db.doc(`dendrite-funded-usage/${attemptId}`).get();
  expect(attempt.exists).toBe(scenario.price === 8);
});

it('restores a funded page debit after the worker records a definitive failure', async () => {
  const { db, adapter } = fixture();
  await db.doc('marketing-fund-days/' + input.day).set({
    paymentMethod: 0,
    registered: 0,
    anonymous: 0,
  });
  const balance = db.doc('api-key-credit/buyer');
  await balance.set({ credit: 20 });
  const funding = createDendriteUsageFunding(adapter);
  const submission = db.doc(`pageFormSubmissions/${attemptId}`);
  await funding.reserve(
    attemptId,
    { ...input, billingUuid: 'buyer' },
    transaction =>
      transaction.create(submission, { fundedUsageAttemptId: attemptId })
  );
  expect((await balance.get()).data().credit).toBe(0);
  const readSubmission = async () => {
    const snapshot = await submission.get();
    return {
      id: attemptId,
      ref: submission,
      updateTime: { seconds: 1, nanoseconds: 0 },
      data: () => snapshot.data(),
      get: key => snapshot.data()?.[key],
    };
  };
  const batches = jest.fn();
  const process = createProcessNewPageHandler({
    db,
    fieldValue: {},
    randomUUID: () => 'unused',
    random: () => 0,
  })((_permission, ref, marker) => ref.update(marker))(batches);
  const handle = observePageFunding(
    process,
    funding.resolve,
    jest.fn(),
    readSubmission
  );
  const original = await readSubmission();
  await handle({}, original, {});
  await handle({}, original, {});

  expect((await submission.get()).data()).toMatchObject({
    processed: true,
    fundedUsageOutcome: 'released',
  });
  expect(batches).not.toHaveBeenCalled();
  expect(await funding.readAttempt(attemptId)).toMatchObject({
    status: 'released',
  });
  expect((await balance.get()).data().credit).toBe(20);
  expect(
    (await balance.collection('lots').doc('legacy').get()).data()
      .remainingCredits
  ).toBe(20);
});

it('settles a synchronous write once and recovers after a lost settlement response', async () => {
  const { db, adapter } = fixture();
  const work = db.doc('moderationReports/report-1');
  const funding = createDendriteUsageFunding(adapter);
  const interrupted = {
    ...funding,
    resolve: jest.fn().mockRejectedValue(new Error('connection lost')),
  };
  const request = { ...input, operationId: 'report-story-variant' };
  const stage = jest.fn(transaction =>
    transaction.create(work, { variant: 'variant-1' })
  );
  await expect(
    commitFundedUsage(interrupted, attemptId, request, stage)
  ).rejects.toThrow('connection lost');
  expect((await work.get()).exists).toBe(true);
  expect(await funding.readAttempt(attemptId)).toMatchObject({
    status: 'reserved',
  });
  await expect(
    commitFundedUsage(funding, attemptId, request, stage)
  ).resolves.toMatchObject({ status: 'settled' });
  expect(stage).toHaveBeenCalledTimes(1);
});

it('does not debit funding when staging the synchronous write fails', async () => {
  const { adapter } = fixture();
  const funding = createDendriteUsageFunding(adapter);
  await expect(
    commitFundedUsage(funding, attemptId, input, () => {
      throw new Error('report already exists');
    })
  ).rejects.toThrow('report already exists');
  expect(await funding.readAttempt(attemptId)).toBeUndefined();
});

it('writes the selected assignment only when settlement commits', async () => {
  const { db, adapter } = fixture();
  const assignment = db.doc('moderators/fixture');
  const funding = createDendriteUsageFunding(adapter);
  await funding.reserve(
    attemptId,
    { ...input, operationId: 'request-moderation-assignment' },
    jest.fn()
  );

  await expect(
    funding.resolve(attemptId, 'settled', () => {
      throw new Error('assignment write failed');
    })
  ).rejects.toThrow('assignment write failed');
  expect(await funding.readAttempt(attemptId)).toMatchObject({
    status: 'reserved',
  });
  expect((await assignment.get()).exists).toBe(false);

  const write = jest.fn(transaction =>
    transaction.set(assignment, { variant: 'chosen' })
  );
  await funding.resolve(attemptId, 'settled', write);
  await funding.resolve(attemptId, 'settled', write);
  expect(write).toHaveBeenCalledTimes(1);
  expect((await assignment.get()).data()).toEqual({ variant: 'chosen' });
  expect(await funding.readAttempt(attemptId)).toMatchObject({
    status: 'settled',
  });
});

it.each(['settled', 'released'])(
  'selects only after funding and records %s',
  async outcome => {
    const { db, adapter } = fixture();
    const funding = createDendriteUsageFunding(adapter);
    const select = jest.fn(async () => {
      expect(await funding.readAttempt(attemptId)).toMatchObject({
        status: 'reserved',
      });
      if (outcome === 'released') throw new Error('No candidate');
      return { variant: 'chosen' };
    });
    const assign = createFundedAssignment(
      adapter,
      {
        hashUsageRequest: () => attemptId,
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
              operationId: 'request-moderation-assignment',
              candidatePriceCredits: 400,
              totalDirectCostUsd: '0.000100',
              observed: { successfulIntents: 1 },
            },
          ],
        }),
      },
      select
    );
    const request = {
      body: { submissionKey: 'aa70b70f-dcce-4a14-9f4d-ee62f9a43c45' },
    };
    if (outcome === 'released') {
      await expect(assign('moderator', request)).rejects.toThrow(
        'No candidate'
      );
      await expect(assign('moderator', request)).rejects.toMatchObject({
        status: 409,
      });
    } else {
      await assign('moderator', request);
      await assign('moderator', request);
    }
    expect(select).toHaveBeenCalledTimes(1);
    expect(await funding.readAttempt(attemptId)).toMatchObject({
      status: outcome,
    });
    expect((await db.doc('moderators/moderator').get()).exists).toBe(
      outcome === 'settled'
    );
  }
);

it('rejects invalid paid allocations and unknown reservations', async () => {
  const { db, adapter } = fixture();
  const paid = createPaidUsageFunding(db);
  const identity = {
    uuid: 'buyer',
    operationAttemptId: attemptId,
    operationType: 'write-story-page',
    eventId: 'reserve',
    snapshotId: 's',
  };
  const ref = db.doc('api-key-credit/buyer');
  await ref.set({ credit: 0 });
  await ref
    .collection('lots')
    .doc('missing-amount')
    .set({ purchaseId: 'missing-amount' });
  await adapter.runTransaction(async tx => {
    const offer = await paid.prepare(tx, identity);
    expect(offer.available).toBe(0);
    offer.stage(0);
    expect(() => offer.stage(1)).toThrow('Paid usage funding changed');
  });
  await expect(
    adapter.runTransaction(tx =>
      paid.resolve(tx, { ...identity, outcome: 'success' })
    )
  ).rejects.toThrow('Cannot resolve paid usage funding');
});

it('settles the paid lot through the Dendrite funding service', async () => {
  const { db, adapter } = fixture();
  await db.doc('marketing-fund-days/' + input.day).set({
    paymentMethod: 0,
    registered: 0,
    anonymous: 0,
  });
  const ref = db.doc('api-key-credit/paid');
  await ref.set({ credit: 20 });
  await ref.collection('lots').doc('lot').set({
    purchaseId: 'lot',
    remainingCredits: 20,
    issuedCredits: 20,
    createdAt: input.day,
    refundable: true,
  });
  const funding = createDendriteUsageFunding(adapter);
  const result = await commitFundedUsage(
    funding,
    attemptId,
    { ...input, billingUuid: 'paid' },
    jest.fn()
  );
  expect(result.status).toBe('settled');
  expect((await ref.get()).data().credit).toBe(0);
});

it('does not count a candidate missing remaining credits at reservation', async () => {
  const { db } = fixture();
  const paid = createPaidUsageFunding(db);
  const get = jest
    .fn()
    .mockResolvedValueOnce({
      docs: [
        {
          ref: 'candidate',
          exists: true,
          data: () => ({ remainingCredits: 1 }),
        },
      ],
    })
    .mockResolvedValueOnce({ exists: true, data: () => ({}) })
    .mockResolvedValueOnce({ exists: true, data: () => ({ credit: 1 }) });
  expect((await paid.prepare({ get }, { uuid: 'buyer' })).available).toBe(0);
  expect(get).toHaveBeenNthCalledWith(2, 'candidate');
});

it.each([3000001, -1, 0.1])(
  'rejects invalid anonymous balance %s before work',
  async anonymous => {
    const { db, ledger, readPaid, stageWork, enqueue } = fixture();
    await db
      .doc(`marketing-fund-days/${input.day}`)
      .set({ anonymous, registered: 4000000, paymentMethod: 3000000 });
    await expect(
      ledger.reserve(attemptId, input, readPaid, stageWork)
    ).rejects.toThrow('Invalid marketing fund balance');
    expect(enqueue).not.toHaveBeenCalled();
  }
);

it('limits aggregate subsidy to ten million credits and renews on the next UTC day', async () => {
  const { db, paid, ledger, readPaid } = fixture();
  await paid.set({ credit: 1 });
  const all = {
    ...input,
    quote: {
      snapshotId: 'fixture',
      priceCredits: 10000001,
      costCredits: 2500000,
    },
  };
  const reserve = (id, data) => ledger.reserve(id, data, readPaid, jest.fn());
  expect((await reserve('full', all)).status).toBe('reserved');
  expect((await reserve('extra', input)).status).toBe('insufficient');
  await paid.set({ credit: 1 });
  expect((await reserve('next', { ...all, day: '2026-12-11' })).status).toBe(
    'reserved'
  );
  const pool = db.doc(`marketing-fund-days/${input.day}`);
  await pool.set({ anonymous: 1, registered: 0, paymentMethod: 0 });
  await expect(ledger.resolve('full', 'released', jest.fn())).rejects.toThrow(
    'Invalid marketing fund balance'
  );
});

it('preserves eligibility until the pool and last paid credit run out', async () => {
  const { db, paid, ledger, readPaid } = fixture();
  await paid.set({ credit: 1 });
  const pool = db.doc('marketing-fund-days/' + input.day);
  await pool.set({ anonymous: 0, registered: 0, paymentMethod: 39 });
  const reserve = (id, tier) =>
    ledger.reserve(id, { ...input, tier }, readPaid, () => {});
  const covered = await reserve('covered', 'registered');
  expect(covered.allocation).toEqual({
    paidCredits: 0,
    subsidies: { paymentMethod: 20 },
  });
  expect((await paid.get()).data().credit).toBe(1);
  const first = await reserve('first', 'registered');
  expect(first.allocation).toEqual({
    paidCredits: 1,
    subsidies: { paymentMethod: 19 },
  });
  expect((await paid.get()).data().credit).toBe(0);
  expect(await reserve('second', 'paymentMethod')).toMatchObject({
    tier: 'registered',
    status: 'insufficient',
  });
  expect(await reserve('first', 'registered')).toEqual(first);
  expect((await pool.get()).data().paymentMethod).toBe(0);
});

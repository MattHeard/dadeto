import { jest } from '@jest/globals';
import { createFundedAssignment } from '../../../../src/core/cloud/assign-moderation-job/funded-assignment.js';
import { createFundedRating } from '../../../../src/core/cloud/submit-moderation-rating/funded-rating.js';
import { createFundedReportWriter } from '../../../../src/core/cloud/report-for-moderation/funded-report.js';
import { createFundedAuthorUuidHandler } from '../../../../src/core/cloud/get-author-uuid-v2/funded-author-uuid.js';
import {
  bindDendriteWriteFunding,
  commitFundedUsage,
  createPricedUsageAttempt,
} from '../../../../src/core/cloud/billing/dendrite-usage-funding.js';
import { submissionCompletionPrecondition } from '../../../../src/core/cloud/billing/submission-completion.js';
import {
  submissionFundingDenialOrThrow,
  submissionFundingRejected,
} from '../../../../src/core/cloud/billing/submission-funding-errors.js';
import { enforcePageSubmissionFunding } from '../../../../src/core/cloud/submit-new-page/enforce-funding.js';
import { createFundedRead } from '../../../../src/core/cloud/billing/funded-read.js';

const key = '01234567-aaaa-4444-8888-0123456789ab';
const request = {
  body: { submissionKey: key },
  headers: { 'idempotency-key': key },
};
const digest = { requestFingerprint: 'test' };
const reserved = { status: 'reserved', allocation: { paidCredits: 0 } };
const settled = { status: 'settled' };
const released = { status: 'released' };
const denied = { status: 'insufficient' };

/**
 * Simulate the values returned by transactional reads at each retry boundary.
 * @param {number} price Published integer price.
 * @returns {object} Request fixture.
 */
function setup(price = 3) {
  const docs = {};
  const tx = {
    set: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    get: async ref => ref.get(),
  };
  const collection = name => {
    if (!docs[name]) {
      const ref = {
        get: jest.fn(async () => ({ data: () => undefined })),
        create: jest.fn(),
      };
      docs[name] = {
        ref,
        doc: () => ref,
        where() {
          return this;
        },
        limit() {
          return this;
        },
        get: jest.fn(async () => ({ empty: true })),
      };
    }
    return docs[name];
  };
  const db = { collection, runTransaction: jest.fn(async fn => fn(tx)) };
  const readSnapshot = jest.fn(async valuationDate => ({
    schemaVersion: 1,
    mode: 'shadow',
    currency: 'USD',
    valuationDate,
    inputSha256: '2'.repeat(64),
    entries: [
      'request-moderation-assignment',
      'submit-moderation-rating',
      'report-story-variant',
      'write-story-page',
      'access-author-profile',
    ].map(operationId => ({
      operationId,
      candidatePriceCredits: price,
      totalDirectCostUsd: '0.000001',
      observed: { successfulIntents: 1 },
    })),
  }));
  const deps = {
    readSnapshot,
    readUid: async () => null,
    hash: () => 'test',
    hashUsageRequest: () => 'test',
    attemptId: () => 'test',
    readAccount: async () => ({ accountId: 'user', tier: 'registered' }),
    deleteField: () => null,
    timestamp: () => 1,
  };
  const value = (name, ...data) => {
    for (const item of data)
      collection(name).ref.get.mockResolvedValueOnce({
        data: () => item,
        exists: Boolean(item),
        updateTime: item?.time,
      });
  };
  const prior = (...data) => value('dendrite-funded-usage', ...data);
  return { db, tx, deps, value, prior, collection };
}

it('guards free concurrent assignments and retries', async () => {
  const { db, deps, value, tx } = setup(2);
  const select = jest.fn(async () => ({ variant: 'chosen' }));
  const assign = createFundedAssignment(db, deps, select);
  await expect(assign('user', {})).rejects.toMatchObject({ status: 400 });
  await assign('user', request);
  expect(tx.create).toHaveBeenCalledTimes(1);
  value('dendrite-free-assignment-attempts', undefined, {}, {});
  await assign('user', request);
  await assign('user', request);
  expect(select).toHaveBeenCalledTimes(2);
  expect(tx.create).toHaveBeenCalledTimes(1);
  select.mockRejectedValueOnce(Error('none'));
  await expect(assign('user', request)).rejects.toThrow('none');
});

it('does not execute denied assignments and respects concurrent outcomes', async () => {
  const { db, deps, prior } = setup(-1);
  const select = jest.fn();
  const assign = createFundedAssignment(db, deps, select);
  await expect(assign('user', request)).rejects.toMatchObject({ status: 503 });
  prior(denied, reserved, settled, reserved, released);
  await expect(assign('user', request)).rejects.toMatchObject({ status: 402 });
  expect(select).not.toHaveBeenCalled();
  select.mockRejectedValueOnce(Error('none'));
  await assign('user', request);
  await expect(assign('user', request)).rejects.toMatchObject({ status: 409 });
});

it('returns a conflict if another read released the reservation', async () => {
  const { db, deps, prior } = setup();
  prior(reserved, released);
  const run = createFundedRead(db, 'open-moderation-review', deps);
  expect(
    (await run('user', key, async () => ({ status: 200, body: {} }))).status
  ).toBe(409);
});

it('rejects invalid and stale rating attempts', async () => {
  const { db, deps, prior, value } = setup(-1);
  const rate = createFundedRating(db, deps);
  expect((await rate('user', true, null)).status).toBe(400);
  prior(
    ...[denied, reserved, settled, released].map(item => ({
      ...item,
      ...digest,
    }))
  );
  value('moderationRatings', digest, {});
  value('moderators', undefined, { variant: 'a' }, { variant: 'a', time: 1 });
  const submit = () => rate('user', true, key);
  for (const status of [402, 201, 409, 201, 409, 404])
    expect((await submit()).status).toBe(status);
  await expect(submit()).rejects.toThrow('update time');
  expect((await submit()).status).toBe(503);
});

it('handles competing free ratings and lost commits without repeating the write', async () => {
  const { db, deps, prior, value, tx } = setup(2);
  const submit = createFundedRating(db, deps);
  const run = () => submit('user', false, key);
  value('moderators', ...Array(5).fill({ variant: 'a', time: 1 }));
  expect((await run()).status).toBe(201);
  expect(tx.update).toHaveBeenCalledTimes(1);
  db.runTransaction
    .mockRejectedValueOnce(Error('outage'))
    .mockRejectedValueOnce({ code: 9 })
    .mockRejectedValue({ code: 6 });
  await expect(run()).rejects.toThrow('outage');
  expect((await run()).status).toBe(409);
  value('moderationRatings', undefined, digest);
  expect((await run()).status).toBe(201);
  prior(undefined, { ...settled, ...digest });
  expect((await run()).status).toBe(201);
});

it('honours anonymous report pricing, duplicate conflicts and exhausted funds', async () => {
  const { db, deps, prior, collection } = setup(2);
  const submit = createFundedReportWriter(db, deps);
  const run = () =>
    submit({}, { reporterIdentity: 'guest', variant: 'variant' });
  const reports = collection('moderationReports');
  await run();
  expect(reports.ref.create).toHaveBeenCalled();
  reports.ref.create.mockRejectedValueOnce({ code: 6 });
  await expect(run()).rejects.toThrow('report_exists');
  reports.get.mockResolvedValueOnce({ empty: false });
  await expect(run()).rejects.toThrow('report_exists');
  prior(denied, denied, reserved, reserved, settled);
  await expect(run()).rejects.toThrow('insufficient_funds');
  await expect(run()).rejects.toThrow('report_exists');
  deps.readSnapshot.mockResolvedValueOnce(null);
  await expect(run()).rejects.toThrow('pricing_unavailable');
  deps.readSnapshot = setup().deps.readSnapshot;
  db.runTransaction.mockResolvedValueOnce(denied);
  await expect(run()).rejects.toThrow('insufficient_funds');
});

it('handles uncertain profile work and pending settlement', async () => {
  const { db, deps, prior } = setup(-1);
  const handle = createFundedAuthorUuidHandler(db, deps);
  expect((await handle({}, {}, 'user')).status).toBe(400);
  const run = () => handle({}, request, 'user');
  expect((await run()).status).toBe(503);
  prior(released, reserved, reserved);
  expect((await run()).status).toBe(409);
  db.runTransaction
    .mockRejectedValueOnce(Error('unknown'))
    .mockResolvedValueOnce('uuid')
    .mockRejectedValueOnce(Error('pending'));
  expect((await run()).body.error).toBe('operation_outcome_unknown');
  expect((await run()).body.error).toBe('operation_settlement_pending');
});

it('supports a keyed free submission and arbitrates creates', async () => {
  const { db, deps, collection, value } = setup(2);
  const save = enforcePageSubmissionFunding(
    jest.fn(),
    deps.readSnapshot,
    deps.readAccount
  );
  const run = () => save({}, db, 'id', digest);
  const ref = collection('pageFormSubmissions').ref;
  await run();
  ref.create.mockRejectedValue({ code: 6 });
  await expect(run()).rejects.toEqual({ code: 6 });
  value('pageFormSubmissions', undefined, digest);
  await run();
  expect(ref.create).toHaveBeenCalledTimes(3);
});

it('refuses inconsistent settlement, invalid quotes and missing preconditions', async () => {
  const { db, deps } = setup();
  const funding = {
    reserve: async () => reserved,
    resolve: async () => released,
  };
  await expect(commitFundedUsage(funding, 'id', {}, jest.fn())).rejects.toThrow(
    'settlement unavailable'
  );
  expect(await commitFundedUsage(funding, 'id', digest, jest.fn())).toBe(
    reserved
  );
  await expect(
    bindDendriteWriteFunding(db, 'op', deps).price({}, 'user')
  ).rejects.toThrow('chargeable price');
  expect(
    createPricedUsageAttempt('day', 'op', {}, { billingUuid: 'payer' })
      .billingUuid
  ).toBe('payer');
  expect(() => submissionCompletionPrecondition({ get: () => 'key' })).toThrow(
    'update time'
  );
  expect(
    submissionFundingDenialOrThrow(submissionFundingRejected('unexpected'))
      .status
  ).toBe(503);
});

it('passes uncorrelated story processing through without logging', async () => {
  const { createStoryProcessingObserver } = await import(
    '../../../../src/core/cloud/process-new-story/shadow.js'
  );
  const info = jest.fn();
  const handler = jest.fn();
  const observe = createStoryProcessingObserver({}, Date.now, () => key, info);
  await observe(handler)({}, { get: () => null });
  expect(handler).toHaveBeenCalledTimes(1);
  expect(info).not.toHaveBeenCalled();
});

it('declines author work when the snapshot or funding store is unavailable', async () => {
  const { db, deps, collection } = setup();
  const handle = createFundedAuthorUuidHandler(db, deps);
  deps.readSnapshot.mockRejectedValueOnce(Error('unavailable'));
  expect((await handle({}, request, 'user')).status).toBe(503);
  collection('dendrite-funded-usage').ref.get.mockRejectedValueOnce(
    Error('unavailable')
  );
  expect((await handle({}, request, 'user')).status).toBe(503);
  expect(db.runTransaction).not.toHaveBeenCalled();
});

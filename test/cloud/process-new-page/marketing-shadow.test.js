import { jest } from '@jest/globals';
import { observePageFunding } from '../../../src/cloud/process-new-page/marketing-shadow.js';

it.each(['settled', 'released'])(
  'recovers a committed %s decision on delivery replay',
  async outcome => {
    const process = jest.fn().mockResolvedValue(null);
    const resolve = jest.fn();
    const report = jest.fn();
    const committed = { get: () => outcome };
    const submission = {
      get: key =>
        key === 'marketingShadowAttemptId' ? 'page-attempt' : undefined,
      id: 'page-attempt',
    };
    const readSubmission = jest.fn().mockResolvedValue(committed);
    await observePageFunding(
      process,
      resolve,
      report,
      readSubmission
    )({}, submission, {});
    expect(readSubmission.mock.calls).toEqual([
      ['page-attempt'],
      ['page-attempt'],
    ]);
    expect(process.mock.calls[0][1]).toBe(committed);
    expect(resolve).toHaveBeenCalledWith('page-attempt', outcome);
    expect(report).not.toHaveBeenCalled();
  }
);

it('replays the committed outcome after a competing worker wins the write', async () => {
  const conflict = Object.assign(new Error('stale submission'), { code: 9 });
  const process = jest
    .fn()
    .mockRejectedValueOnce(conflict)
    .mockResolvedValue(null);
  const resolve = jest.fn();
  const report = jest.fn();
  const snapshot = {
    id: 'page-attempt',
    get: key => (key === 'fundedUsageAttemptId' ? 'page-attempt' : undefined),
  };
  const committed = {
    get: key => (key === 'fundedUsageOutcome' ? 'settled' : undefined),
  };
  const readSubmission = jest
    .fn()
    .mockResolvedValueOnce(snapshot)
    .mockResolvedValue(committed);
  const handle = observePageFunding(process, resolve, report, readSubmission);
  await expect(handle({}, snapshot, {})).rejects.toBe(conflict);
  expect(resolve).not.toHaveBeenCalled();
  await handle({}, snapshot, {});
  expect(process.mock.calls[1][1]).toBe(committed);
  expect(resolve).toHaveBeenCalledWith('page-attempt', 'settled', true);
});

it('reads the current submission for a keyed free-page delivery', async () => {
  const process = jest.fn().mockResolvedValue(null);
  const resolve = jest.fn();
  const report = jest.fn();
  const original = {
    id: 'free-page',
    get: key => (key === 'requestFingerprint' ? 'digest' : undefined),
  };
  const committed = { data: () => ({ processed: true }) };
  const readSubmission = jest.fn().mockResolvedValue(committed);
  await observePageFunding(
    process,
    resolve,
    report,
    readSubmission
  )({}, original, {});
  expect(process.mock.calls[0][1]).toBe(committed);
  expect(resolve).not.toHaveBeenCalled();
});

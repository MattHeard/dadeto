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

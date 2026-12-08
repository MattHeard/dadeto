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
      get: () => 'page-attempt',
      ref: { get: async () => committed },
    };
    await observePageFunding(process, resolve, report)({}, submission, {});
    expect(process.mock.calls[0][1]).toBe(committed);
    expect(resolve).toHaveBeenCalledWith('page-attempt', outcome);
    expect(report).not.toHaveBeenCalled();
  }
);

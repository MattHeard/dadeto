import { expect, jest, test } from '@jest/globals';
import {
  parseReportPath,
  parseReportDocument,
} from '../../src/logic/boundary/local/algzoo-report.js';
import {
  accuracyOutput,
  coverageCostOutput,
} from '../../src/logic/core/local/algzoo-report.js';

test('requires exactly one path and preserves its spelling', () => {
  expect(parseReportPath([])).toEqual({ ok: false, error: 'usage' });
  expect(parseReportPath(['a', 'b'])).toEqual({ ok: false, error: 'usage' });
  expect(parseReportPath([' a '])).toEqual({ ok: true, value: ' a ' });
});

test('distinguishes malformed files from decoder failures', () => {
  const decode = jest.fn(() => 'decoded');
  expect(parseReportDocument('{', decode)).toEqual({
    ok: false,
    error: 'json',
  });
  expect(decode).not.toHaveBeenCalled();
  expect(parseReportDocument('[1]', decode)).toEqual({
    ok: true,
    value: 'decoded',
  });
  expect(decode).toHaveBeenCalledWith([1]);
  expect(() =>
    parseReportDocument('null', () => {
      throw new Error('decoder failed');
    })
  ).toThrow('decoder failed');
});

const rejected = {
  valid: false,
  errors: [{ code: 'first' }, { code: 'second' }],
};
const analysis = { valid: true, analysis: { cost: 5 } };
const report = { valid: true, markdown: '# Done\n' };

test('prints ordered error codes for the failing stage only', () => {
  const render = jest.fn(() => rejected);
  expect(accuracyOutput(rejected)).toEqual({
    exitCode: 1,
    text: 'Invalid accuracy report: first, second.\n',
  });
  expect(coverageCostOutput(rejected, render)).toEqual({
    exitCode: 1,
    text: 'Invalid locked pair input: first, second.\n',
  });
  expect(render).not.toHaveBeenCalled();
  expect(coverageCostOutput(analysis, render)).toEqual({
    exitCode: 1,
    text: 'Could not render coverage-cost report: first, second.\n',
  });
  expect(render).toHaveBeenCalledWith(analysis);
});

test('preserves successful Markdown verbatim', () => {
  const expected = { exitCode: 0, text: '# Done\n' };
  expect(accuracyOutput(report)).toEqual(expected);
  expect(coverageCostOutput(analysis, () => report)).toEqual(expected);
});

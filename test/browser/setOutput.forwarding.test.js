import {
  setOutput,
  setTemporary,
} from '../../src/core/browser/createSectionSetter.js';
import { jest } from '@jest/globals';
it('applies each setter only to its own section and preserves the original state', () => {
  const original = {
    output: { nested: { a: 1 }, list: [1, 2] },
    temporary: { keep: true },
  };
  const save = jest.fn();
  const env = new Map([
    ['getData', () => original],
    ['setLocalTemporaryData', save],
  ]);
  const patch = '{"nested":{"b":2},"list":[3]}';
  expect(setOutput(patch, env)).toBe('Success: Output data deep merged.');
  expect(setTemporary(patch, env)).toBe('Success: Temporary data deep merged.');
  expect(save.mock.calls[0][0]).toEqual({
    output: { nested: { a: 1, b: 2 }, list: [3] },
    temporary: { keep: true },
  });
  expect(save.mock.calls[1][0]).toEqual({
    output: original.output,
    temporary: { keep: true, nested: { b: 2 }, list: [3] },
  });
  expect(save.mock.calls[0][0].temporary).not.toBe(original.temporary);
  expect(original.output.nested).toEqual({ a: 1 });
});

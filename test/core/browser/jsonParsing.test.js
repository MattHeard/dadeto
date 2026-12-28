import { expect, test } from '@jest/globals';
import { parseJsonOrNull } from '../../../src/core/commonCore.js';
import { parseJsonObject } from '../../../src/core/browser/browserUtilities.js';

test.each([
  ['{"value": 1}', { value: 1 }],
  ['[1, 2]', [1, 2]],
  ['invalid', null],
  ['null', null],
])('both JSON readers handle %s', (input, expected) => {
  expect(parseJsonOrNull(input)).toEqual(expected);
  expect(parseJsonObject(input)).toEqual(expected);
});

test.each([false, 0, 'text'])(
  'only the general JSON reader accepts %p',
  value => {
    const input = JSON.stringify(value);
    expect(parseJsonOrNull(input)).toBe(value);
    expect(parseJsonObject(input)).toBeNull();
  }
);

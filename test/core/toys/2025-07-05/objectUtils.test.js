import { describe, expect, test } from '@jest/globals';
import {
  pick,
  mapValues,
  deepClone,
} from '../../../../src/core/browser/browser-core.js';

describe('object helpers for add dendrite page', () => {
  test('selects and transforms requested values', () => {
    const selected = pick({ a: 1, b: 2 }, ['a', 'missing']);
    expect(selected).toEqual({ a: 1 });
    expect(mapValues(selected, value => value + 1)).toEqual({ a: 2 });
  });
  test('clones nested page data independently', () => {
    const page = { options: ['first'] };
    const copy = deepClone(page);
    copy.options.push('second');
    expect(page.options).toEqual(['first']);
  });
});

import { asNullableObject } from '../../../../src/logic/boundary/nullableObject.js';
import {
  asNullableString,
  asStringWithFallback,
  asNullableInteger,
  normalizeStringArray,
  toSourceObject,
} from '../../../../src/logic/boundary/local/values.js';

describe('Notion value helpers', () => {
  it('recognizes object-like values and normalizes source objects', () => {
    expect(asNullableObject({ value: 1 })).toEqual({ value: 1 });
    expect(asNullableObject(null)).toBeNull();
    expect(asNullableObject('text')).toBeNull();
    const source = { value: 1 };
    expect(toSourceObject(source)).toBe(source);
    expect(toSourceObject(null)).toEqual({});
  });

  it('normalizes nullable and fallback strings', () => {
    expect(asNullableString('value')).toBe('value');
    expect(asNullableString(1)).toBeNull();
    expect(asStringWithFallback('value', 'fallback')).toBe('value');
    expect(asStringWithFallback(undefined, 'fallback')).toBe('fallback');
  });

  it('trims strings and discards invalid list items', () => {
    expect(
      normalizeStringArray([' one ', 2, ' ', 'two'], ['fallback'])
    ).toEqual(['one', 'two']);
    expect(normalizeStringArray([], ['fallback'])).toEqual(['fallback']);
  });
});

it.each([null, 'one', [], ['  ', false]])(
  'copies fallback values for %j',
  input => {
    const fallback = ['default'];
    const result = normalizeStringArray(input, fallback);
    expect(result).toEqual(fallback);
    expect(result).not.toBe(fallback);
  }
);

it('preserves empty strings and accepts arrays as object-like sources', () => {
  expect(asNullableString('')).toBe('');
  expect(asStringWithFallback('', 'fallback')).toBe('');
  const list = [];
  expect(toSourceObject(list)).toBe(list);
});

it('accepts integer exponents without coercion', () => {
  expect(asNullableInteger(-2)).toBe(-2);
  expect(asNullableInteger('1')).toBeNull();
  expect(asNullableInteger(1.2)).toBeNull();
});

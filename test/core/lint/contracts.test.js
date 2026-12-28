import { expect, test } from '@jest/globals';
import createArityRule from '../../../src/lint/no-parameter-bag-arity-smuggling.js';
import wrapperRule from '../../../src/lint/tautological-wrapper.js';
import {
  getPropertyKeyName,
  readComment,
} from '../../../src/logic/boundary/lint/wrapper-metadata.js';

test('preserve the ESLint option schemas and public diagnostic messages', () => {
  expect([createArityRule().meta, wrapperRule.meta]).toMatchInlineSnapshot(`
    [
      {
        "docs": {
          "description": "report transport-only parameter bags that exceed the effective parameter limit",
        },
        "messages": {
          "excessiveEffectiveArity": "Function has syntactic arity {{syntacticArity}} and effective arity {{effectiveArity}} (maximum {{maximumArity}}). Decompose the function instead of packing parameters into an object.",
        },
        "schema": [
          {
            "minimum": 1,
            "type": "integer",
          },
        ],
        "type": "suggestion",
      },
      {
        "docs": {
          "description": "Disallow wrapper functions that only forward their inputs unchanged.",
        },
        "messages": {
          "tautologicalWrapper": "This function only forwards its inputs unchanged. Inline it, add real logic, or document an exemption if it is a public API boundary.",
        },
        "schema": [],
        "type": "suggestion",
      },
    ]
  `);
});

test('only named identifiers and string literals identify public keys', () => {
  expect(
    getPropertyKeyName({ type: 'Identifier', name: 'key', value: 'extra' })
  ).toBe('key');
  expect(getPropertyKeyName({ type: 'Literal', value: 1 })).toBeNull();
  expect(getPropertyKeyName({ type: 'Literal', value: '' })).toBe('');
  expect(
    getPropertyKeyName({ type: 'PrivateIdentifier', name: 'x' })
  ).toBeNull();
  expect(getPropertyKeyName({ type: 'Identifier', name: 'x' })).toBe('x');
});

test('wrapper exemptions require the complete marker anywhere in the comment', () => {
  expect(readComment(' tautological-wrapper: allow API ')).toEqual({
    exempt: true,
  });
  expect(readComment(' tautological-wrapper: ')).toEqual({ exempt: false });
});

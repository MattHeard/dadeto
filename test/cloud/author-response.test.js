import { operationResponse } from '../../src/logic/core/cloud/author-response.js';
import { parseIdempotencyKey } from '../../src/logic/boundary/cloud/idempotency-key.js';

test('returns the author UUID only on confirmed settlement', () => {
  expect(operationResponse('author', true)).toEqual({
    status: 200,
    body: { uuid: 'author' },
  });
  expect(operationResponse('author', false)).toEqual({
    status: 503,
    body: { error: 'operation_settlement_pending' },
  });
});
test('accepts trimmed keys at both length limits and the full ASCII alphabet', () => {
  for (const value of ['a', 'AZaz09._:-', 'X'.repeat(128)]) {
    expect(parseIdempotencyKey(` ${value} `)).toEqual({ ok: true, value });
  }
});
test('rejects repeated headers, unsafe characters and invalid lengths', () => {
  for (const value of [
    undefined,
    ['one'],
    123,
    '',
    '   ',
    'x'.repeat(129),
    '!ok',
    'ok!',
    'a b',
    'a/b',
    'a@b',
    'a[b',
    'a`b',
    'a{b',
  ]) {
    expect(parseIdempotencyKey(value)).toEqual({
      ok: false,
      error: 'idempotency_key_required',
    });
  }
});

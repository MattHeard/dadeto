import { expect, test } from '@jest/globals';
import { createMemoryResult } from '../../../src/logic/core/browser/toys/2026-05-28/memoryResult.js';

test('copies the normalized address and accepts an error location override', () => {
  const request = { memoryLocation: 'temporary', path: 'x.y' };
  expect(createMemoryResult(request, { value: 0 })).toEqual({
    ...request,
    value: 0,
  });
  expect(createMemoryResult(request, { error: 'missing' }, 'unknown')).toEqual({
    memoryLocation: 'unknown',
    path: 'x.y',
    error: 'missing',
  });
});

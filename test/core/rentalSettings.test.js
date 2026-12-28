import { expect, it } from '@jest/globals';
import { DEFAULT_RUNNER_ID } from '../../src/logic/core/object-minute-rental-search/search-config.js';
import { durationMilliseconds } from '../../src/logic/core/object-minute-rental-search/timing.js';

it('selects the first runner by default', () => {
  expect(DEFAULT_RUNNER_ID).toBe('RUNNER-1');
});

it('preserves fractional seconds when converting placement durations', () => {
  expect(durationMilliseconds(2.125)).toBe(2125);
});

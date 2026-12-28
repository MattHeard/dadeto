import {
  parseBackoffBounds,
  parseIdlePoll,
} from '../../../src/logic/boundary/local/notion-codex/backoff.js';
import {
  binaryDelayMs,
  nextIdleExponent,
  getNextPollAfterIso,
} from '../../../src/logic/core/local/notion-codex/backoff.js';

const getNextIdleBackoffExponent = options =>
  nextIdleExponent(
    parseIdlePoll(options.previousExponent),
    options.initialExponent,
    parseBackoffBounds(options)
  );
const getBinaryBackoffDelayMs = options =>
  binaryDelayMs(
    options.exponent,
    options.baseDelayMs,
    parseBackoffBounds(options)
  );

describe('notion codex backoff helpers', () => {
  test('increments and clamps the idle exponent', () => {
    expect(
      getNextIdleBackoffExponent({
        previousExponent: 3,
        initialExponent: 1,
        maxExponent: 4,
      })
    ).toBe(4);
    expect(
      getNextIdleBackoffExponent({
        previousExponent: 9,
        initialExponent: 1,
        maxExponent: 4,
      })
    ).toBe(4);
  });

  test('falls back to the configured bounds when exponent settings are missing', () => {
    expect(
      getNextIdleBackoffExponent({
        previousExponent: null,
        initialExponent: 2,
        maxExponent: 5,
      })
    ).toBe(2);
    expect(
      getNextIdleBackoffExponent({
        previousExponent: 1.5,
        initialExponent: 0,
        maxExponent: 5,
      })
    ).toBe(0);
    expect(
      getNextIdleBackoffExponent({
        previousExponent: '1.5',
        initialExponent: 0,
        maxExponent: 5,
      })
    ).toBe(0);
    expect(
      getNextIdleBackoffExponent({
        previousExponent: undefined,
        initialExponent: -1,
        maxExponent: 5,
      })
    ).toBe(-1);
    expect(
      getBinaryBackoffDelayMs({
        exponent: 0,
        baseDelayMs: 1000,
        initialExponent: 2,
        maxExponent: 5,
      })
    ).toBe(4000);
    expect(
      getBinaryBackoffDelayMs({
        exponent: 3,
        baseDelayMs: 1000,
        initialExponent: 0,
        maxExponent: 6,
      })
    ).toBe(8000);
    expect(
      getBinaryBackoffDelayMs({
        exponent: 7,
        baseDelayMs: 1000,
        initialExponent: 'not-a-number',
        maxExponent: undefined,
      })
    ).toBe(1000);
  });

  test('schedules the next poll timestamp from a delay', () => {
    expect(
      getNextPollAfterIso({
        now: new Date('2026-04-30T07:45:00.000Z'),
        delayMs: 60000,
      })
    ).toBe('2026-04-30T07:46:00.000Z');
  });
});

test('keeps negative and zero bounds and prioritizes the upper cap', () => {
  expect(
    parseBackoffBounds({ initialExponent: -2, maxExponent: 0 })
  ).toStrictEqual({ min: -2, max: 0 });
  expect(
    parseBackoffBounds({ initialExponent: 3, maxExponent: 1.5 })
  ).toStrictEqual({ min: 3, max: 3 });
  expect(nextIdleExponent(parseIdlePoll(0), 2, { min: 2, max: 1 })).toBe(1);
  expect(nextIdleExponent(parseIdlePoll(0), 0, { min: 0, max: 4 })).toBe(1);
  expect(binaryDelayMs(2, 7, { min: 0, max: 4 })).toBe(28);
});

test('distinguishes a first poll from a previous zero exponent', () => {
  expect(parseIdlePoll('0')).toStrictEqual({ kind: 'initial' });
  expect(parseIdlePoll(0)).toStrictEqual({ kind: 'repeat', previous: 0 });
});

import { describe, expect, it } from '@jest/globals';
import {
  getTidePhase,
  isTideWindowOpen,
} from '../../../../src/logic/boundary/browser/game/chronoflow/tide.js';

describe('Chronoflow trusted tide phase', () => {
  it('uses explicit Internet epoch input and cycles through four stable phases', () => {
    expect(getTidePhase(0, 120000)).toBe('rising');
    expect(getTidePhase(30000, 120000)).toBe('high');
    expect(getTidePhase(60000, 120000)).toBe('falling');
    expect(getTidePhase(90000, 120000)).toBe('low');
    expect(getTidePhase(120000, 120000)).toBe('rising');
  });

  it('rejects invalid time and tide cycle inputs', () => {
    expect(() => getTidePhase(-1)).toThrow(RangeError);
    expect(() => getTidePhase(Number.NaN)).toThrow(RangeError);
    expect(() => getTidePhase(0, 3)).toThrow(RangeError);
    expect(() => getTidePhase(0, 120000.5)).toThrow(RangeError);
  });

  it('opens a timed phase only for a synchronized trusted epoch', () => {
    expect(isTideWindowOpen({ status: 'synchronized', epochMs: 30000 })).toBe(
      true
    );
    expect(isTideWindowOpen({ status: 'synchronized', epochMs: 0 })).toBe(
      false
    );
    expect(isTideWindowOpen({ status: 'stale', epochMs: 30000 })).toBe(false);
    expect(isTideWindowOpen({ status: 'offline', epochMs: null })).toBe(false);
    expect(
      isTideWindowOpen(
        {
          status: 'synchronized',
          epochMs: 30000,
        },
        { requiredPhase: 'low' }
      )
    ).toBe(false);
  });

  it('requires the full uncertainty interval to stay inside the tide phase', () => {
    expect(
      isTideWindowOpen({
        status: 'synchronized',
        epochMs: 32000,
        uncertaintyMs: 2000,
      })
    ).toBe(true);
    expect(
      isTideWindowOpen({
        status: 'synchronized',
        epochMs: 31000,
        uncertaintyMs: 2000,
      })
    ).toBe(false);
    expect(
      isTideWindowOpen({
        status: 'synchronized',
        epochMs: 45000,
        uncertaintyMs: 15000,
      })
    ).toBe(false);
    expect(
      isTideWindowOpen({
        status: 'synchronized',
        epochMs: 45000,
        uncertaintyMs: -1,
      })
    ).toBe(false);
  });
});

it('classifies the minimum period and the default cycle', () => {
  expect(getTidePhase(7, 4)).toBe('low');
  expect(getTidePhase(30000)).toBe('high');
  expect(() => getTidePhase(Infinity)).toThrow(
    'Tide epoch must be a non-negative finite number.'
  );
  expect(() => getTidePhase(1, 0)).toThrow(
    'Tide period must be a safe integer of at least 4 ms.'
  );
});

it('checks both ends of a custom phase and rejects excessive uncertainty', () => {
  const rising = (epochMs, uncertaintyMs, periodMs = 40) =>
    isTideWindowOpen(
      { status: 'synchronized', epochMs, uncertaintyMs },
      { requiredPhase: 'rising', periodMs }
    );
  expect(rising(42, 2)).toBe(true);
  expect(rising(48, 2)).toBe(false);
  expect(rising(1, 2)).toBe(false);
  expect(rising(5, 40)).toBe(false);
  // At this magnitude both endpoints round back to the same instant.
  expect(rising(2 ** 60, 0.5, 4)).toBe(false);
  expect(rising(null, 0)).toBe(false);
  expect(rising(NaN, 0)).toBe(false);
  expect(rising(-1, NaN)).toBe(false);
  expect(rising(-1, null)).toBe(false);
  expect(rising(-1, -1)).toBe(false);
  expect(() => rising(-1, 0)).toThrow(RangeError);
  expect(() => rising(1, 100, 3)).toThrow(RangeError);
});

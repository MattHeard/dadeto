import { writingEventPeriod } from '../../src/logic/core/cloud/observation-time.js';
import {
  parseObservationWindow,
  parseWritingWindow,
} from '../../src/logic/boundary/cloud/observation-window.js';

const day = '2024-02-29';
const windowStart = new Date('2024-02-29T00:00:00.000Z');
const windowEnd = new Date('2024-03-01T00:00:00.000Z');
test('includes leap day and permits exact or later completion cutoffs', () => {
  expect(parseObservationWindow(day)).toEqual({
    ok: true,
    value: { windowStart, windowEnd },
  });
  for (const cutoffTime of [windowEnd, new Date('2024-03-04T12:00:00.000Z')]) {
    expect(parseWritingWindow(day, cutoffTime.toISOString())).toEqual({
      ok: true,
      value: { windowStart, windowEnd, cutoffTime },
    });
  }
});
test('rejects invalid and rolled dates before the cutoff', () => {
  for (const bad of ['invalid', '2023-02-29', '2024-02-30']) {
    expect(parseWritingWindow(bad, 'invalid')).toEqual({
      ok: false,
      error: 'Expected an observation date in YYYY-MM-DD format',
    });
  }
});
test('requires a canonical UTC cutoff covering the whole day', () => {
  for (const bad of [
    'invalid',
    '2024-02-29T23:59:59.999Z',
    '2024-03-01T00:00:00Z',
  ]) {
    expect(parseWritingWindow(day, bad)).toEqual({
      ok: false,
      error:
        'Expected a UTC ISO cutoff at or after the end of the observation day',
    });
  }
});

test('uses half-open day and completion intervals', () => {
  const cutoffTime = new Date('2024-03-02T00:00:00.000Z');
  const period = { windowStart, windowEnd, cutoffTime };
  expect(writingEventPeriod(period, new Date(windowStart.getTime() - 1))).toBe(
    'outside'
  );
  expect(writingEventPeriod(period, windowStart)).toBe('day');
  expect(writingEventPeriod(period, new Date(windowEnd.getTime() - 1))).toBe(
    'day'
  );
  expect(writingEventPeriod(period, windowEnd)).toBe('late');
  expect(writingEventPeriod(period, new Date(cutoffTime.getTime() - 1))).toBe(
    'late'
  );
  expect(writingEventPeriod(period, cutoffTime)).toBe('outside');
});

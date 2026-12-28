import { expect, it } from '@jest/globals';
import {
  normalizeNotionCodexState,
  normalizeNotionCodexOutcome,
} from '../../src/logic/boundary/local/notion-storage.js';

it('restores a fresh state from absent or malformed data', () => {
  const empty = {
    version: 1,
    lastPollAt: null,
    lastOutcome: 'idle',
    lastSummary: '',
    idleBackoffExponent: null,
    nextPollAfter: null,
    activeRun: null,
    eventLog: [],
  };
  expect(normalizeNotionCodexState(null)).toStrictEqual(empty);
  expect(
    normalizeNotionCodexState({ eventLog: 'invalid', activeRun: false })
  ).toStrictEqual(empty);
});

it('keeps only the latest twenty poll events without changing the original', () => {
  const events = Array.from({ length: 25 }, (_, i) => i);
  const fields = {
    version: 1,
    lastPollAt: 'then',
    lastOutcome: 'done',
    lastSummary: 'success',
    idleBackoffExponent: 2,
    nextPollAfter: 'later',
    activeRun: { id: 'run' },
  };
  expect(
    normalizeNotionCodexState({ ...fields, eventLog: events })
  ).toStrictEqual({ ...fields, eventLog: events.slice(5) });
  expect(events).toHaveLength(25);
});

it('reads outcome fields without inheriting values from a prototype', () => {
  const valid = { outcome: 'done', summary: 'saved' };
  expect(normalizeNotionCodexOutcome(valid)).toStrictEqual(valid);
  expect(normalizeNotionCodexOutcome(Object.create(valid))).toStrictEqual({
    outcome: 'unknown',
    summary: '',
  });
  expect(normalizeNotionCodexOutcome(null)).toStrictEqual({
    outcome: 'unknown',
    summary: '',
  });
});

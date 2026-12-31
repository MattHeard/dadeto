import { asNullableObject } from '../nullableObject.js';
import {
  asNullableString,
  asStringWithFallback,
  asNullableInteger,
  toSourceObject,
} from './values.js';

/**
 * @param {unknown} value Candidate list.
 * @returns {Array<unknown>} Latest event entries.
 */
function asEventLog(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.slice(-20);
}

/**
 * @param {unknown} value Candidate state.
 * @returns {{
 * version: 1, lastPollAt:string|null, lastOutcome:string, lastSummary:string,
 * idleBackoffExponent:number|null, nextPollAfter:string|null,
 * activeRun:Record<string,unknown>|null, eventLog:unknown[]
 * }} Normalized poller state.
 */
export function normalizeNotionCodexState(value) {
  const source = toSourceObject(value);

  return {
    version: 1,
    lastPollAt: asNullableString(source.lastPollAt),
    lastOutcome: asStringWithFallback(source.lastOutcome, 'idle'),
    lastSummary: asStringWithFallback(source.lastSummary, ''),
    idleBackoffExponent: asNullableInteger(source.idleBackoffExponent),
    nextPollAfter: asNullableString(source.nextPollAfter),
    activeRun: asNullableObject(source.activeRun),
    eventLog: asEventLog(source.eventLog),
  };
}

/**
 * Read the own enumerable fields of a persisted run outcome.
 * @param {unknown} value Decoded file contents.
 * @returns {{outcome:string,summary:string}} Normalized outcome.
 */
export function normalizeNotionCodexOutcome(value) {
  const record = { ...toSourceObject(value) };
  return {
    outcome: asStringWithFallback(record.outcome, 'unknown'),
    summary: asStringWithFallback(record.summary, ''),
  };
}

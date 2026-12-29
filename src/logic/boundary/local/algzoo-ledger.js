import { TERMINAL_SESSION_EVENT_TYPES } from '../../core/local/algzoo-audit.js';
import { GENESIS_HASH } from '../../core/local/algzoo-ledger.js';

/** @typedef {import('../../core/local/algzoo-ledger.js').VerifiedRecord} VerifiedRecord */
/** @typedef {import('../../core/local/algzoo-ledger.js').AuditEvent} AuditEvent */
/** @typedef {import('../../core/local/algzoo-ledger.js').Digest} Digest */
/**
 * @template T
 * @typedef {{ok: true, value: T} | {ok: false, error: Error}} Outcome
 */

/** @type {Set<unknown>} */
const events = new Set([
  'session-started',
  ...TERMINAL_SESSION_EVENT_TYPES,
  'pair-scored',
  'pair-scoring-failed',
]);

const payloadError = 'Audit payload must be a record without held-out fields.';

/**
 * @param {unknown} value Candidate JSON object.
 * @param {string} message Diagnostic for the current input.
 * @returns {Outcome<Record<string, unknown>>} Object fields or shape rejection.
 */
function parseRecord(value, message) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, error: new TypeError(message) };
  }
  return { ok: true, value: /** @type {Record<string, unknown>} */ (value) };
}

/**
 * Clone and sort nested objects without changing the order of array elements.
 * @param {unknown} value Candidate JSON value.
 * @param {boolean} payload Whether to enforce payload field restrictions.
 * @returns {unknown} Canonical value.
 */
function canonicalize(value, payload) {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    Number.isFinite(value)
  )
    return value;
  if (Array.isArray(value))
    return value.map(child => canonicalize(child, payload));
  if (typeof value === 'object') {
    const record = /** @type {Record<string, unknown>} */ (value);
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map(key => {
          if (payload && /held.?out|ground.?truth|evaluator.?input/i.test(key))
            throw new TypeError(payloadError);
          return [key, canonicalize(record[key], payload)];
        })
    );
  }
  throw new TypeError('Audit payload contains a non-JSON value.');
}

/**
 * @param {unknown} eventType Lifecycle event name.
 * @param {unknown} payload Candidate payload.
 * @returns {Outcome<AuditEvent>} Canonical audit event or a safe rejection.
 */
export function parseAuditEvent(eventType, payload) {
  if (!events.has(eventType)) {
    return {
      ok: false,
      error: new TypeError('Audit event type is not supported.'),
    };
  }
  const fields = parseRecord(payload, payloadError);
  if (!fields.ok) return fields;
  try {
    const sorted = /** @type {Record<string, unknown>} */ (
      canonicalize(fields.value, true)
    );
    return {
      ok: true,
      value: { eventType: /** @type {string} */ (eventType), payload: sorted },
    };
  } catch (error) {
    return { ok: false, error: /** @type {Error} */ (error) };
  }
}

/**
 * @param {string} text Ledger file contents.
 * @returns {Outcome<Record<string, unknown>[]>} JSONL objects or a file-level failure.
 */
function parseLines(text) {
  if (text === '') return { ok: true, value: [] };
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  if (lines.some(line => line.trim() === '')) {
    return {
      ok: false,
      error: new Error('Audit ledger contains an empty record.'),
    };
  }
  const malformed = 'Audit ledger contains malformed JSON.';
  const records = [];
  for (const line of lines) {
    let candidate;
    try {
      candidate = JSON.parse(line);
    } catch {
      return { ok: false, error: new Error(malformed) };
    }
    const record = parseRecord(candidate, malformed);
    if (!record.ok) return { ok: false, error: new Error(malformed) };
    records.push(record.value);
  }
  return { ok: true, value: records };
}

/**
 * @param {string} text Stored JSONL.
 * @param {Digest} digest Injected SHA-256 operation.
 * @returns {Outcome<VerifiedRecord[]>} Verified history or the first rejected record.
 */
export function parseAuditLedger(text, digest) {
  const parsed = parseLines(text);
  if (!parsed.ok) return parsed;
  let previousHash = GENESIS_HASH;
  for (const [index, record] of parsed.value.entries()) {
    const event = parseAuditEvent(record.eventType, record.payload);
    if (!event.ok) return event;
    const { hash, ...unsigned } = record;
    if (
      record.sequence !== index + 1 ||
      record.previousHash !== previousHash ||
      typeof hash !== 'string' ||
      hash !== digest(JSON.stringify(canonicalize(unsigned, false)))
    ) {
      return {
        ok: false,
        error: new Error(
          `Audit ledger hash chain is invalid at record ${index + 1}.`
        ),
      };
    }
    previousHash = hash;
  }
  return { ok: true, value: /** @type {VerifiedRecord[]} */ (parsed.value) };
}

import { readFileSync } from 'node:fs';

const observationDate = process.argv[2];
const windowStart = new Date(`${observationDate}T00:00:00.000Z`);
if (
  Number.isNaN(+windowStart) ||
  windowStart.toISOString().slice(0, 10) !== observationDate
) {
  throw new TypeError('Expected an observation date in YYYY-MM-DD format');
}
const windowEnd = new Date(+windowStart + 86_400_000);
const entries = JSON.parse(readFileSync(0, 'utf8'));
if (!Array.isArray(entries))
  throw new TypeError('Expected a JSON array of log entries');

const attempts = new Map();
for (const { timestamp, jsonPayload } of entries) {
  const loggedAt = new Date(timestamp);
  if (typeof timestamp !== 'string' || Number.isNaN(+loggedAt)) {
    throw new TypeError('Missing or invalid log timestamp');
  }
  if (loggedAt < windowStart || loggedAt >= windowEnd) continue;
  const {
    event,
    schemaVersion,
    intentId,
    attemptId,
    status,
    lookupCompleted,
    writeCompleted,
    elapsedMs,
  } = jsonPayload;
  if (
    event !== 'dendrite.intent.observation' ||
    schemaVersion !== 1 ||
    intentId !== 'report-story-variant' ||
    typeof attemptId !== 'string' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(attemptId) ||
    ![null, 201, 400, 405, 409].includes(status) ||
    typeof lookupCompleted !== 'boolean' ||
    typeof writeCompleted !== 'boolean' ||
    (writeCompleted && !lookupCompleted) ||
    (status !== null &&
      (lookupCompleted !== [201, 409].includes(status) ||
        writeCompleted !== (status === 201))) ||
    !Number.isSafeInteger(elapsedMs) ||
    elapsedMs < 0
  ) {
    throw new TypeError('Invalid moderation report observation');
  }
  const observation = { status, lookupCompleted, writeCompleted, elapsedMs };
  const existing = attempts.get(attemptId);
  if (existing && JSON.stringify(existing) !== JSON.stringify(observation)) {
    throw new Error('Conflicting observations for one attempt');
  }
  attempts.set(attemptId, observation);
}

const outcomes = { accepted: 0, duplicate: 0, rejected: 0, unresolved: 0 };
const totals = { completedLookups: 0, completedWrites: 0, handlerElapsedMs: 0 };
for (const {
  status,
  lookupCompleted,
  writeCompleted,
  elapsedMs,
} of attempts.values()) {
  const outcome = {
    201: 'accepted',
    409: 'duplicate',
    400: 'rejected',
    405: 'rejected',
    null: 'unresolved',
  }[status];
  outcomes[outcome]++;
  totals.completedLookups += Number(lookupCompleted);
  totals.completedWrites += Number(writeCompleted);
  totals.handlerElapsedMs += elapsedMs;
}

process.stdout.write(
  JSON.stringify(
    {
      schemaVersion: 1,
      intentId: 'report-story-variant',
      observationDate,
      attempts: attempts.size,
      outcomes,
      totals,
    },
    null,
    2
  ) + '\n'
);

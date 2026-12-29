export const TERMINAL_SESSION_EVENT_TYPES = Object.freeze([
  'session-finished',
  'run-failed',
  'budget-stopped',
  'run-interrupted',
]);

/**
 * Return original starts in ledger order, including repeated starts whose
 * session has no terminal event anywhere in the verified chain.
 * @template {{eventType: string}} T
 * @param {Array<{record: T, sessionId: string}>} sessions Events with usable session IDs.
 * @returns {T[]} Unfinished starts.
 */
export function interruptedSessions(sessions) {
  const completed = new Set(
    sessions
      .filter(({ record }) =>
        TERMINAL_SESSION_EVENT_TYPES.includes(record.eventType)
      )
      .map(({ sessionId }) => sessionId)
  );
  return sessions
    .filter(
      ({ record, sessionId }) =>
        record.eventType === 'session-started' && !completed.has(sessionId)
    )
    .map(({ record }) => record);
}

/**
 * Emit only verified metadata, never session IDs or payloads.
 * @param {{hash: string}[]} records Verified ledger records.
 * @param {number} interruptedSessionCount Unfinished starts.
 * @returns {string} Formatted status line.
 */
export function formatAuditStatus(records, interruptedSessionCount) {
  const summary = {
    hashChain: 'verified',
    recordCount: records.length,
    headHash: records.at(-1)?.hash ?? null,
    interruptedSessionCount,
  };
  return `${JSON.stringify(summary, null, 2)}\n`;
}

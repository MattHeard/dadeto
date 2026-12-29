/**
 * Ledger verification establishes the payload shape. Only events with a
 * string session ID participate in session tracking.
 * @template {{payload: Record<string, unknown>}} T
 * @param {T[]} records Verified records with optional session metadata.
 * @returns {Array<{record: T, sessionId: string}>} Trackable events in ledger order.
 */
export function parseAuditSessions(records) {
  return records.flatMap(record => {
    const sessionId = record.payload.sessionId;
    return typeof sessionId === 'string' ? [{ record, sessionId }] : [];
  });
}

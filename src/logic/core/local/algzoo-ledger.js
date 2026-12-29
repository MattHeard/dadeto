/** @typedef {{eventType: string, payload: Record<string, unknown>}} AuditEvent */
/** @typedef {AuditEvent & {hash: string, sequence: number, previousHash: string}} VerifiedRecord */
/** @typedef {(value: string) => string} Digest */

export const GENESIS_HASH = '0'.repeat(64);

/**
 * Sign an event whose nested payload keys have already been sorted by the parser.
 * Keep the serialized fields in canonical order for both the digest and JSONL.
 * @param {VerifiedRecord[]} history Verified chain.
 * @param {AuditEvent} event Parsed event.
 * @param {Digest} digest Injected SHA-256 operation.
 * @returns {{record: VerifiedRecord, line: string}} Record and its append representation.
 */
export function nextLedgerEntry(history, event, digest) {
  const { eventType, payload } = event;
  const previousHash = history.at(-1)?.hash ?? GENESIS_HASH;
  const sequence = history.length + 1;
  const hash = digest(
    JSON.stringify({ eventType, payload, previousHash, sequence })
  );
  const record = { eventType, hash, payload, previousHash, sequence };
  return { record, line: `${JSON.stringify(record)}\n` };
}

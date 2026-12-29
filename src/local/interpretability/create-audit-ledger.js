import { ledgerFiles } from './ledger-files.js';
import { parseAuditEvent, parseAuditLedger } from '../../logic/boundary/local/algzoo-ledger.js';
import { nextLedgerEntry } from '../../logic/core/local/algzoo-ledger.js';
import { parseAuditSessions } from '../../logic/boundary/local/algzoo-audit.js';
import { interruptedSessions } from '../../logic/core/local/algzoo-audit.js';

/** @typedef {import('../../logic/core/local/algzoo-ledger.js').VerifiedRecord} VerifiedRecord */

/**
 * @param {import('./ledger-files.js').LedgerOptions} options Local ledger operations.
 * @returns {{append: (eventType: string, payload: unknown) => Promise<VerifiedRecord>, readAll: () => Promise<VerifiedRecord[]>, readInterruptedSessions: () => Promise<VerifiedRecord[]>}} Serialized ledger operations.
 */
export function createAuditLedger(options) {
  const files = ledgerFiles(options);
  /** @type {Promise<unknown>} */
  let appendQueue = Promise.resolve();
  const readAll = async () => {
    const history = parseAuditLedger(await files.read(), options.sha256Impl);
    if (!history.ok) throw history.error;
    return history.value;
  };
  const append = (/** @type {string} */ eventType, /** @type {unknown} */ payload) => {
    const task = appendQueue.then(async () => {
      const event = parseAuditEvent(eventType, payload);
      if (!event.ok) throw event.error;
      const entry = nextLedgerEntry(await readAll(), event.value, options.sha256Impl);
      await files.append(entry.line);
      return entry.record;
    });
    appendQueue = task.catch(() => {});
    return task;
  };
  const readInterruptedSessions = async () =>
    interruptedSessions(parseAuditSessions(await readAll()));
  return Object.freeze({ append, readAll, readInterruptedSessions });
}

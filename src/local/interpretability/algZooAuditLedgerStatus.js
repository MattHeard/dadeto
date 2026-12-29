import { parseAuditSessions } from '../../logic/boundary/local/algzoo-audit.js';
import {
  formatAuditStatus,
  interruptedSessions,
} from '../../logic/core/local/algzoo-audit.js';

/**
 * Create a read-only command that reports verified AlgZoo ledger metadata.
 * @param {{readAll: () => Promise<import('../../core/local/interpretability/algZooAuditLedger.js').VerifiedRecord[]>, writeStdout: (text: string) => void, writeStderr: (text: string) => void, setExitCode: (code: number) => void}} dependencies Ledger reader and output effects.
 * @returns {(args?: string[]) => Promise<void>} Command handler.
 */
export function createAlgZooAuditLedgerStatusCommand(dependencies) {
  if (
    typeof dependencies?.readAll !== 'function' ||
    typeof dependencies.writeStdout !== 'function' ||
    typeof dependencies.writeStderr !== 'function' ||
    typeof dependencies.setExitCode !== 'function'
  ) {
    throw new TypeError('Audit ledger status dependencies are required.');
  }
  return async (args = []) => {
    if (args.length !== 0) {
      dependencies.writeStderr(
        'Usage: npm run interpretability:algzoo:audit-ledger-status\n'
      );
      dependencies.setExitCode(2);
      return;
    }
    try {
      const records = await dependencies.readAll();
      const starts = interruptedSessions(parseAuditSessions(records));
      dependencies.writeStdout(formatAuditStatus(records, starts.length));
    } catch {
      dependencies.writeStderr('Could not verify the AlgZoo audit ledger.\n');
      dependencies.setExitCode(1);
    }
  };
}

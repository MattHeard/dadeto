/**
 * @typedef {{
 *   ledgerPath: string,
 *   pathModule: {dirname: (path: string) => string},
 *   mkdirImpl: (path: string, options: {recursive: true, mode: number}) => Promise<unknown>,
 *   readFileImpl: (path: string, encoding: 'utf8') => Promise<string>,
 *   appendFileImpl: (path: string, data: string, options: {encoding: 'utf8', mode: number}) => Promise<void>,
 *   sha256Impl: (value: string) => string
 * }} LedgerOptions
 */

/**
 * @param {LedgerOptions} options File operations and ledger path.
 * @returns {{read: () => Promise<string>, append: (line: string) => Promise<void>}} Private JSONL storage.
 */
export function ledgerFiles(options) {
  if (
    typeof options?.ledgerPath !== 'string' ||
    options.ledgerPath.trim() === '' ||
    typeof options.sha256Impl !== 'function' ||
    typeof options.readFileImpl !== 'function' ||
    typeof options.appendFileImpl !== 'function' ||
    typeof options.mkdirImpl !== 'function' ||
    typeof options.pathModule?.dirname !== 'function'
  ) {
    throw new TypeError('A ledger path and injected file/digest effects are required.');
  }
  return {
    async read() {
      try {
        return await options.readFileImpl(options.ledgerPath, 'utf8');
      } catch (error) {
        if (error?.code === 'ENOENT') return '';
        throw error;
      }
    },
    async append(line) {
      const dir = options.pathModule.dirname(options.ledgerPath);
      await options.mkdirImpl(dir, { recursive: true, mode: 0o700 });
      await options.appendFileImpl(options.ledgerPath, line, { encoding: 'utf8', mode: 0o600 });
    },
  };
}

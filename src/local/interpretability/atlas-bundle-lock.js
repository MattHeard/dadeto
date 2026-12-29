import { storageError } from '../../logic/core/local/atlas-storage.js';

/** @typedef {import('../../logic/core/local/atlas-storage.js').BundleFiles} BundleFiles */
/**
 * @param {{resolvedPath: string, pathModule: {dirname: (path: string) => string}, mkdirImpl: typeof import('node:fs/promises').mkdir, rmImpl: typeof import('node:fs/promises').rm, lockTimeoutMs?: number, retryDelayMs?: number, sleepImpl: (delay: number) => Promise<void>, nowImpl: () => number}} options Lock dependencies.
 * @returns {BundleFiles['withLock']} Exclusive operation runner.
 */
export function createBundleLock(options) {
  const { resolvedPath, pathModule, mkdirImpl, rmImpl, sleepImpl, nowImpl,
    lockTimeoutMs = 5000, retryDelayMs = 25 } = options;
  const lockPath = `${resolvedPath}.lock`;
  /** @param {number} startedAt Lock request start. @returns {Promise<void>} Acquisition. */
  async function acquire(startedAt) {
    try {
      await mkdirImpl(lockPath, { mode: 0o700 });
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      if (nowImpl() - startedAt >= lockTimeoutMs) {
        throw storageError('bundle-storage-lock-timeout');
      }
      await sleepImpl(retryDelayMs);
      await acquire(startedAt);
    }
  }

  /**
   * @template T
   * @param {() => Promise<T>} operation Work protected by the bundle lock.
   * @returns {Promise<T>} Operation result.
   */
  async function withLock(operation) {
    await mkdirImpl(pathModule.dirname(resolvedPath), {
      mode: 0o700,
      recursive: true,
    });
    await acquire(nowImpl());
    try {
      return await operation();
    } finally {
      await rmImpl(lockPath, { recursive: true, force: true });
    }
  }

  return withLock;
}

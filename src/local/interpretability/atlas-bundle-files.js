import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createBundleLock } from './atlas-bundle-lock.js';

/**
 * @param {{bundlePath: string, pathModule?: typeof path, readFileImpl?: typeof readFile, mkdirImpl?: typeof mkdir, writeFileImpl?: typeof writeFile, renameImpl?: typeof rename, rmImpl?: typeof rm, randomIdImpl?: () => string, sleepImpl?: (ms: number) => Promise<void>, nowImpl?: () => number, lockTimeoutMs?: number, retryDelayMs?: number}} options Local storage operations.
 * @returns {import('../../logic/core/local/atlas-storage.js').BundleFiles} Atomic file operations.
 */
export function createBundleFiles(options) {
  const pathModule = options.pathModule ?? path;
  const resolvedPath = pathModule.resolve(options.bundlePath);
  const readFileImpl = options.readFileImpl ?? readFile;
  const writeFileImpl = options.writeFileImpl ?? writeFile;
  const renameImpl = options.renameImpl ?? rename;
  const rmImpl = options.rmImpl ?? rm;
  const randomIdImpl = options.randomIdImpl ?? randomUUID;
  const withLock = createBundleLock({
    resolvedPath, pathModule, rmImpl,
    mkdirImpl: options.mkdirImpl ?? mkdir, nowImpl: options.nowImpl ?? Date.now,
    sleepImpl: options.sleepImpl ?? (ms => new Promise(resolve => setTimeout(resolve, ms))),
    lockTimeoutMs: options.lockTimeoutMs, retryDelayMs: options.retryDelayMs,
  });
  return {
    withLock,
    readCurrent: () => readFileImpl(resolvedPath, 'utf8'),
    async writeAtomically(json) {
      const tempPath = `${resolvedPath}.${randomIdImpl()}.tmp`;
      try {
        await writeFileImpl(tempPath, json, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
        await renameImpl(tempPath, resolvedPath);
      } finally {
        await rmImpl(tempPath, { force: true });
      }
    },
  };
}

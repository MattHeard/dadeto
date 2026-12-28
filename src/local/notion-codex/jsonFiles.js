import { isMissingFileError } from '../../core/index.js';

/** @typedef {import('../../../types/allow-effects').AllowEffects} AllowEffects */

/**
 * Capture file operations while resolving paths at the time of each effect.
 * @param {{
 *   mkdirImpl: (permission: AllowEffects, dir: string, options: {recursive: boolean}) => Promise<void>,
 *   readFileImpl: (file: string, encoding: 'utf8') => Promise<string>,
 *   writeFileImpl: (permission: AllowEffects, file: string, contents: string, encoding: 'utf8') => Promise<void>,
 *   bindEffectBoundary: import('../../../types/allow-effects').AllowEffectsBoundary
 * }} options File operations.
 * @returns {{
 *   read: <T>(file: () => string, parse: (raw: unknown) => T, missing: () => T) => Promise<T>,
 *   write: (dir: () => string, file: () => string, value: () => unknown) => Promise<void>
 * }} JSON file access.
 */
export function createJsonFiles(options) {
  const { mkdirImpl, readFileImpl, writeFileImpl } = options;
  return {
    async read(file, parse, missing) {
      try {
        const text = await readFileImpl(file(), 'utf8');
        return parse(JSON.parse(text));
      } catch (error) {
        if (isMissingFileError(error)) return missing();
        throw error;
      }
    },
    write(dir, file, value) {
      return options.bindEffectBoundary(async permission => {
        await mkdirImpl(permission, dir(), { recursive: true });
        await writeFileImpl(
          permission,
          file(),
          JSON.stringify(value(), null, 2),
          'utf8'
        );
      });
    },
  };
}

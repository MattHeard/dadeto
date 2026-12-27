import { parseEntrypoint } from '../../src/logic/boundary/build/entrypoint-pattern.js';
/**
 * @param {(path:string) => string} readSource Fixture source reader.
 * @returns {(path:string) => ReturnType<typeof parseEntrypoint>} Parsed reader.
 */
export function readParsedSource(readSource) {
  return path => parseEntrypoint(readSource(path));
}

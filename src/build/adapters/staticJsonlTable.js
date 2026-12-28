import * as input from '../../logic/boundary/build/staticJsonlTable.js';
import * as table from '../../logic/core/build/staticJsonlTable.js';
/** @typedef {{index:number, values:Record<string,string|number>}} StaticTableRow */
/** @typedef {{source:string, columns:string[], collapsed?:boolean}} Definition */
/** @typedef {{columns:string[], collapsed:boolean, rows:StaticTableRow[]}} Table */
/**
 * Compose static table parsing/rendering with explicit source capabilities.
 * @param {{fileSystem: {readFileSync: (path: string, encoding: 'utf8') => string}, paths: {resolve: (...parts: string[]) => string, isAbsolute: (path: string) => boolean}, defaultDataRoot: string}} dependencies Source reader, path operations and authored root.
 * @returns {{parseStaticJsonlTable: (entry: {source: string, columns: string[], collapsed?: boolean}, options?: {dataRoot?: string}) => {columns: string[], collapsed: boolean, rows: StaticTableRow[]}, renderStaticJsonlTable: (entry: {source: string, columns: string[], collapsed?: boolean}, options?: {dataRoot?: string}) => string, validateDefinition: (entry: {source: string, columns: string[], collapsed?: boolean}) => void}} Bound table helpers.
 */
export function createStaticJsonlTable(dependencies) {
  /** @param {Definition} entry Table descriptor. */
  function validateDefinition(entry) {
    const result = input.parseDefinition(entry, path =>
      dependencies.paths.isAbsolute(path)
    );
    if (!result.ok) throw result.error;
  }
  /**
   * @param {Definition} entry Table descriptor.
   * @param {{dataRoot?:string}} options Optional source root.
   * @returns {Table} Parsed, ordered table.
   */
  function parseStaticJsonlTable(entry, options = {}) {
    validateDefinition(entry);
    const dataRoot = options.dataRoot ?? dependencies.defaultDataRoot;
    const sourcePath = dependencies.paths.resolve(dataRoot, entry.source);
    let source;
    try {
      source = dependencies.fileSystem.readFileSync(sourcePath, 'utf8');
    } catch (error) {
      throw new Error(
        `Invalid static JSONL table: unable to read ${entry.source}`,
        { cause: error }
      );
    }

    const result = input.parseRows(entry, source);
    if (!result.ok) throw result.error;
    return table.orderTable(entry, result.value);
  }
  return {
    parseStaticJsonlTable,
    validateDefinition,
    renderStaticJsonlTable: (entry, options) =>
      table.renderTable(parseStaticJsonlTable(entry, options)),
  };
}

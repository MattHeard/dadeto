/** @typedef {{index:number, values:Record<string,string|number>}} StaticTableRow */
/** @typedef {{source:string, columns:string[], collapsed?:boolean}} Definition */
/** @typedef {{columns:string[], collapsed:boolean, rows:StaticTableRow[]}} Table */
/**
 * Throw a consistent table validation error.
 * @param {string} message Validation failure.
 * @returns {never} Always throws.
 */
function fail(message) {
  throw new TypeError(`Invalid static JSONL table: ${message}`);
}

/**
 * Preserve failure objects for the caller that owns error reporting.
 * @template T
 * @param {()=>T} read Pure decoder.
 * @returns {{ok:true,value:T}|{ok:false,error:unknown}} Parse outcome.
 */
function decode(read) {
  try {
    return { ok: true, value: read() };
  } catch (error) {
    return { ok: false, error };
  }
}

/**
 * Parse a descriptor before resolving any filesystem paths.
 * @param {unknown} input Authored descriptor.
 * @param {(path:string)=>boolean} isAbsolute Platform path predicate.
 * @returns {{ok:true,value:Definition}|{ok:false,error:unknown}} Accepted definition or diagnostic.
 */
export function parseDefinition(input, isAbsolute) {
  return decode(() => {
    const entry = /** @type {Definition} */ (input);
    if (!entry || typeof entry !== 'object') fail('entry must be an object');
    if (typeof entry.source !== 'string' || !entry.source.trim())
      fail('source must be a non-empty string');
    if (!Array.isArray(entry.columns) || entry.columns.length === 0)
      fail('columns must be a non-empty array');
    if (entry.columns.some(column => typeof column !== 'string' || !column))
      fail('columns must contain non-empty strings');
    if (new Set(entry.columns).size !== entry.columns.length)
      fail('columns must be unique');
    if (isAbsolute(entry.source) || entry.source.split(/[\\/]/).includes('..'))
      fail('source must stay inside the static data directory');

    return entry;
  });
}

/**
 * Read JSONL cells and require consistent column types before ordering.
 * @param {Definition} entry Validated descriptor.
 * @param {string} source Raw JSONL.
 * @returns {{ok:true,value:{rows:StaticTableRow[],types:Record<string,string|undefined>}}|{ok:false,error:unknown}} Projected rows or diagnostic.
 */
export function parseRows(entry, source) {
  return decode(() => {
    /** @type {StaticTableRow[]} */
    const rows = [];
    source.split(/\r?\n/).forEach((line, lineIndex) => {
      if (!line.trim()) return;
      let value;
      try {
        value = JSON.parse(line);
      } catch (error) {
        throw new Error(
          `Invalid static JSONL table: malformed JSON on line ${lineIndex + 1}`,
          { cause: error }
        );
      }
      if (!value || typeof value !== 'object' || Array.isArray(value))
        fail(`line ${lineIndex + 1} must contain a JSON object`);
      const record = /** @type {Record<string, unknown>} */ (value);
      /** @type {Record<string, string|number>} */
      const projected = {};
      entry.columns.forEach(column => {
        if (!Object.prototype.hasOwnProperty.call(record, column))
          fail(`line ${lineIndex + 1} is missing column ${column}`);
        const cell = record[column];
        if (
          (typeof cell !== 'number' && typeof cell !== 'string') ||
          (typeof cell === 'number' && !Number.isFinite(cell))
        )
          fail(
            `column ${column} contains an unsupported value on line ${lineIndex + 1}`
          );
        projected[column] = cell;
      });
      rows.push({ index: rows.length, values: projected });
    });
    /** @type {Record<string, string|undefined>} */
    const types = Object.fromEntries(
      entry.columns.map(column => [column, undefined])
    );
    rows.forEach(row =>
      entry.columns.forEach(column => {
        const type = typeof row.values[column];
        if (types[column] === undefined) types[column] = type;
        else if (types[column] !== type)
          fail(`column ${column} contains inconsistent JSON types`);
      })
    );

    return { rows, types };
  });
}

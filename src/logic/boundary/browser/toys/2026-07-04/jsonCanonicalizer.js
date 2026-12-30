/**
 * Convert a JSON string into stable, pretty-printed canonical JSON.
 * @param {string} input JSON payload string.
 * @returns {string} Canonicalized JSON string or structured error JSON.
 */
export function jsonCanonicalizer(input) {
  try {
    return JSON.stringify(JSON.parse(input, sortObjectKeys), null, 2);
  } catch {
    return JSON.stringify({
      error: 'Invalid JSON input: malformed JSON',
    });
  }
}

/**
 * Sort each object as the parser visits it, retaining array order.
 * @param {string} _key Property name supplied by the parser.
 * @param {unknown} value Parsed JSON value.
 * @returns {unknown} Object with sorted keys or the original array or scalar.
 */
function sortObjectKeys(_key, value) {
  return value === null || typeof value !== 'object' || Array.isArray(value)
    ? value
    : sortedRecord(/** @type {Record<string, unknown>} */ (value));
}

/**
 * @param {Record<string, unknown>} fields Parsed object.
 * @returns {Record<string, unknown>} Fields in canonical order.
 */
function sortedRecord(fields) {
  return Object.keys(fields)
    .sort()
    .reduce((record, name) => {
      record[name] = fields[name];
      return record;
    }, /** @type {Record<string, unknown>} */ ({}));
}

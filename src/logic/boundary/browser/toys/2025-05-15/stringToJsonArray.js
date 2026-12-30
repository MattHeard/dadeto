/**
 * @param {unknown} input Comma-delimited input or a missing value.
 * @returns {string} JSON array of nonempty trimmed fields.
 */
export function stringToJsonArrayToy(input) {
  const text = typeof input === 'string' ? input : '';
  return JSON.stringify(
    text
      .split(',')
      .map(field => field.trim())
      .filter(Boolean)
  );
}

/**
 * Preserve object identity, including arrays, when reading stored values.
 * @param {unknown} value Candidate object.
 * @returns {Record<string, unknown> | null} Stored object or null.
 */
export function asNullableObject(value) {
  return typeof value === 'object'
    ? /** @type {Record<string,unknown>|null} */ (value)
    : null;
}

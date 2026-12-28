/**
 * @param {unknown} value Candidate integer.
 * @returns {number | null} Integer or null.
 */
export function asNullableInteger(value) {
  if (!Number.isInteger(value)) {
    return null;
  }

  return /** @type {number} */ (value);
}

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

/**
 * @param {unknown} value Candidate string.
 * @returns {string | null} String or null.
 */
export function asNullableString(value) {
  return typeof value === 'string' ? value : null;
}

/**
 * @param {unknown} value Candidate source.
 * @returns {Record<string, unknown>} Source object or empty object.
 */
export function toSourceObject(value) {
  return asNullableObject(value) ?? {};
}

/**
 * @param {unknown} value Candidate string.
 * @param {string} fallback Fallback value.
 * @returns {string} String or fallback.
 */
export function asStringWithFallback(value, fallback) {
  switch (typeof value) {
    case 'string':
      return value;
    default:
      return fallback;
  }
}

/**
 * @param {unknown} value Candidate string array.
 * @param {string[]} fallback Fallback string array.
 * @returns {string[]} Normalized string array.
 */
export function normalizeStringArray(value, fallback) {
  if (!Array.isArray(value)) {
    return [...fallback];
  }

  const normalized = value
    .filter(item => typeof item === 'string')
    .map(item => item.trim())
    .filter(Boolean);

  if (normalized.length > 0) {
    return normalized;
  }
  return [...fallback];
}

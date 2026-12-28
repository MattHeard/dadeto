/**
 * Read integer exponents without coercing strings or fractional values.
 * @param {unknown} value Candidate persisted exponent.
 * @returns {number | null} Valid exponent or an absent value.
 */
export function parseExponent(value) {
  return Number.isInteger(value) ? /** @type {number} */ (value) : null;
}

/**
 * Apply the idle polling defaults independently to both bounds.
 * @param {{initialExponent?:unknown,maxExponent?:unknown}} settings Backoff configuration.
 * @returns {{min:number,max:number}} Integer bounds in configured order.
 */
export function parseBackoffBounds(settings) {
  const min = parseExponent(settings.initialExponent) ?? 0;
  return { min, max: parseExponent(settings.maxExponent) ?? min };
}

/**
 * @param {unknown} value Stored credit field.
 * @returns {number} Finite credit balance or zero for missing or invalid values.
 */
export function parseCreditBalance(value) {
  return Number.isFinite(value) ? /** @type {number} */ (value) : 0;
}

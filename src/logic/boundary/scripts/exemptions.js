/**
 * Decode the baseline using own enumerable keys, including legacy array indexes.
 * Malformed or absent maps never suppress a finding.
 * @param {string} source Exemption configuration JSON.
 * @returns {Set<string>} Paths accepted by the gate.
 */
export function parseExemptions(source) {
  try {
    const input = /** @type {{exemptions?: unknown}|null} */ (
      JSON.parse(source)
    );
    const entries = input?.exemptions;
    if (!entries || typeof entries !== 'object') return new Set();
    return new Set(Object.keys(entries));
  } catch {
    return new Set();
  }
}

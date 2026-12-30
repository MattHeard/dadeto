/**
 * @param {unknown} input Raw toy value.
 * @returns {{ok:true,value:string}|{ok:false,error:'{}'}} Display text for a recognized value.
 */
function parseBooleanText(input) {
  if (typeof input === 'boolean') return { ok: true, value: String(input) };
  if (typeof input === 'string') {
    /** @type {Record<string,unknown>} */
    const words = { true: true, false: false };
    const value = words[input.toLowerCase()];
    if (value !== undefined) return { ok: true, value: String(value) };
  }
  return { ok: false, error: '{}' };
}

/**
 * @param {unknown} input Raw toy value.
 * @returns {string} Object literal text used by the toy presenter.
 */
export function coerceToBoolean(input) {
  const result = parseBooleanText(input);
  return result.ok ? `{ value: ${result.value} }` : result.error;
}

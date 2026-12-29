/** @typedef {string & {readonly __idempotencyKey: unique symbol}} IdempotencyKey */

/**
 * @param {unknown} header Raw idempotency header.
 * @returns {{ok:true,value:IdempotencyKey}|{ok:false,error:'idempotency_key_required'}} Trimmed ASCII key or public diagnostic.
 */
export function parseIdempotencyKey(header) {
  if (typeof header === 'string') {
    const key = header.trim();
    if (/^[A-Za-z0-9._:-]{1,128}$/.test(key))
      return { ok: true, value: /** @type {IdempotencyKey} */ (key) };
  }
  return { ok: false, error: 'idempotency_key_required' };
}

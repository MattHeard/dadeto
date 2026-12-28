/**
 * Preserve non-JSON responses and map empty bodies to null.
 * @param {string} text Raw response.
 * @returns {unknown} Decoded body.
 */
function decodeBody(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Extract only string error codes and messages from structured failures.
 * @param {unknown} body Decoded response.
 * @returns {string} Failure details.
 */
function errorDetails(body) {
  if (typeof body !== 'object' || body === null) return String(body);
  const record = /** @type {Record<string,unknown>} */ (body);
  return [record.code, record.message]
    .filter(value => typeof value === 'string' && value)
    .join(' - ');
}

/**
 * Interpret a Notion HTTP response without accessing the network.
 * @param {boolean} ok HTTP success flag.
 * @param {number} status HTTP status code.
 * @param {string} text Raw response body.
 * @returns {{ok:true,value:unknown}|{ok:false,error:string}} Response or diagnostic.
 */
export function parseNotionResponse(ok, status, text) {
  const body = decodeBody(text);
  if (ok) return { ok: true, value: body };
  return {
    ok: false,
    error: `Notion API request failed with HTTP ${status}: ${errorDetails(body)}`,
  };
}

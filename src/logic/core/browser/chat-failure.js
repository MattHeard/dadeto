const rejectedStatuses = new Set([400, 401, 403, 413, 429]);
const rejectedConflicts = new Set([
  'insufficient_credit',
  'idempotency_key_conflict',
]);
const unavailableServices = new Set([
  'chat_unavailable',
  'pricing_unavailable',
  'billing_identity_unavailable',
  'rate_limit_unavailable',
]);

/**
 * @param {number} status HTTP response status.
 * @param {string} code Parsed service error code.
 * @returns {{resetAttempt:boolean,message:string}} Retry decision and user-facing message.
 */
export function chatFailure(status, code) {
  return {
    resetAttempt: isDefiniteFailure(status, code),
    message: describeChatError(code),
  };
}

/**
 * Identify failures known to have no provider side effect.
 * @param {number} status HTTP status.
 * @param {string} error Error code.
 * @returns {boolean} Whether retry can safely use a new key.
 */
function isDefiniteFailure(status, error) {
  return (
    rejectedStatuses.has(status) ||
    (status === 409 && rejectedConflicts.has(error)) ||
    (status === 503 && unavailableServices.has(error))
  );
}

/**
 * Map a stable server error code to a user-facing message.
 * @param {string} error Stable server error code.
 * @returns {string} User-facing explanation.
 */
function describeChatError(error) {
  if (error === 'insufficient_credit')
    return 'There are not enough credits for this message.';
  if (error === 'rate_limited')
    return 'You have reached the short-term message limit. Try again shortly.';
  if (error === 'operation_pending')
    return 'The previous reply is still being confirmed. Retry this message later.';
  if (error === 'unauthorized') return 'Sign in again to send a message.';
  if (error === 'chat_unavailable') return 'Chat is temporarily unavailable.';
  return 'The reply could not be confirmed. Retry the same message.';
}

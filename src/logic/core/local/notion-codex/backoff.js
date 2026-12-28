/** @typedef {{min:number,max:number}} Bounds */

/**
 * Limit a candidate to the configured range, giving the maximum precedence.
 * @param {number} exponent Candidate exponent.
 * @param {Bounds} bounds Configured limits.
 * @returns {number} Bounded exponent.
 */
function clampExponent(exponent, bounds) {
  return Math.min(Math.max(exponent, bounds.min), bounds.max);
}

/**
 * Advance an idle poll or start at the configured initial exponent.
 * @param { {kind:'initial'} | {kind:'repeat', previous:number} } poll Idle state.
 * @param {number} initial Configured starting exponent.
 * @param {Bounds} bounds Configured limits.
 * @returns {number} Next idle exponent.
 */
export function nextIdleExponent(poll, initial, bounds) {
  const candidate = poll.kind === 'repeat' ? poll.previous + 1 : initial;
  return clampExponent(candidate, bounds);
}

/**
 * Calculate the binary polling delay.
 * @param {number} exponent Requested exponent.
 * @param {number} baseDelayMs Delay at exponent zero.
 * @param {Bounds} bounds Configured limits.
 * @returns {number} Delay in milliseconds.
 */
export function binaryDelayMs(exponent, baseDelayMs, bounds) {
  return baseDelayMs * 2 ** clampExponent(exponent, bounds);
}

/**
 * @param {{ now: Date, delayMs: number }} options Schedule input.
 * @returns {string} ISO timestamp for the next poll.
 */
export function getNextPollAfterIso(options) {
  return new Date(options.now.getTime() + options.delayMs).toISOString();
}

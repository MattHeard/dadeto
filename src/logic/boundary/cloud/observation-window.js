/** @typedef {import('../../core/cloud/observation-time.js').ObservationWindow} ObservationWindow */

/**
 * @param {string} day UTC day supplied by the publisher.
 * @returns {{ok:true,value:ObservationWindow}|{ok:false,error:string}} Half-open UTC day or a date error.
 */
export function parseObservationWindow(day) {
  const windowStart = new Date(`${day}T00:00:00Z`);
  if (
    Number.isNaN(windowStart.getTime()) ||
    windowStart.toISOString().slice(0, 10) !== day
  )
    return {
      ok: false,
      error: 'Expected an observation date in YYYY-MM-DD format',
    };
  const windowEnd = new Date(windowStart.getTime() + 86_400_000);
  return { ok: true, value: { windowStart, windowEnd } };
}

/**
 * @param {string} day UTC enqueue day.
 * @param {string} cutoff Exclusive event cutoff, including late completions.
 * @returns {{ok:true,value:import('../../core/cloud/observation-time.js').WritingWindow}|{ok:false,error:string}} Complete writing observation period or a diagnostic.
 */
export function parseWritingWindow(day, cutoff) {
  const result = parseObservationWindow(day);
  if (!result.ok) return result;
  const cutoffTime = new Date(cutoff);
  if (
    Number.isNaN(cutoffTime.getTime()) ||
    cutoffTime < result.value.windowEnd ||
    cutoffTime.toISOString() !== cutoff
  )
    return {
      ok: false,
      error:
        'Expected a UTC ISO cutoff at or after the end of the observation day',
    };
  return { ok: true, value: { ...result.value, cutoffTime } };
}

/** @typedef {{windowStart: Date, windowEnd: Date}} ObservationWindow */
/** @typedef {ObservationWindow & {cutoffTime: Date}} WritingWindow */

/**
 * @param {WritingWindow} period Enqueue day and exclusive event cutoff.
 * @param {Date} loggedAt Valid event timestamp.
 * @returns {'outside'|'day'|'late'} Only events on the day can start a cohort.
 */
export function writingEventPeriod(period, loggedAt) {
  if (loggedAt < period.windowStart || loggedAt >= period.cutoffTime)
    return 'outside';
  return loggedAt < period.windowEnd ? 'day' : 'late';
}

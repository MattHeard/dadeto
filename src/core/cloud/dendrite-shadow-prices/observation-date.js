/**
 * @param {string} observationDate ISO UTC date.
 * @returns {Date} Start of the observation day.
 */
export function observationStart(observationDate) {
  const windowStart = new Date(`${observationDate}T00:00:00Z`);
  if (
    Number.isNaN(Number(windowStart)) ||
    windowStart.toISOString().slice(0, 10) !== observationDate
  ) {
    throw new TypeError('Expected an observation date in YYYY-MM-DD format');
  }
  return windowStart;
}

import {
  advanceWorldTime,
  stageAt,
} from '../../../../core/browser/game/threefold/crisisTime.js';
/** @typedef {import('../../../../core/browser/game/threefold/crisisTime.js').CrisisClock} CrisisClock */
/** @typedef {import('../../../../core/browser/game/threefold/crisisTime.js').CrisisThresholds} CrisisThresholds */

/** @type {Set<unknown>} */
const WORLD_ACTIONS = new Set([
  'travel',
  'combat',
  'interaction',
  'wait',
  'failed-action',
]);

/**
 * Start a deterministic episode at the rising stage.
 * @param {unknown} thresholds Authored thresholds.
 * @returns {CrisisClock} Independent episode clock.
 */
export function createCrisisClock(thresholds) {
  const parsed = parseThresholds(thresholds);
  if (!parsed.ok) throw parsed.error;
  return {
    elapsedMinutes: 0,
    stage: 'rising',
    thresholds: { ...parsed.value },
  };
}

/**
 * Ignore events without a positive world-action cost.
 * @param {unknown} clock Saved clock.
 * @param {unknown} event Simulation event.
 * @returns {CrisisClock} Updated or unchanged clock.
 */
export function advanceCrisisClock(clock, event) {
  const parsed = parseClock(clock);
  if (!parsed.ok) throw parsed.error;
  const action = clockRecord(event);
  if (!action || !WORLD_ACTIONS.has(action.type)) return parsed.value;
  const duration = action.elapsedGameMinutes;
  if (!finite(duration) || duration <= 0) return parsed.value;
  return advanceWorldTime(parsed.value, duration);
}

/**
 * @param {unknown} value Candidate input.
 * @returns {Record<string, unknown>|null} Object input or null for a missing record.
 */
function clockRecord(value) {
  return typeof value === 'object'
    ? /** @type {Record<string,unknown>|null} */ (value)
    : null;
}

/**
 * @param {unknown} value Candidate duration.
 * @returns {value is number} Whether the duration is finite.
 */
function finite(value) {
  return Number.isFinite(value);
}

/**
 * Parse positive, strictly ordered stage boundaries.
 * @param {unknown} input Authored data.
 * @returns {{ok:true,value:CrisisThresholds}|{ok:false,error:Error}} Ordered thresholds or a configuration error.
 */
function parseThresholds(input) {
  const value = clockRecord(input);
  if (!value)
    return {
      ok: false,
      error: new TypeError('Crisis stage thresholds are required.'),
    };
  const {
    urgentAtMinutes: urgent,
    surgeAtMinutes: surge,
    aftermathAtMinutes: end,
  } = value;
  if (
    !finite(urgent) ||
    !finite(surge) ||
    !finite(end) ||
    urgent <= 0 ||
    urgent >= surge ||
    surge >= end
  )
    return {
      ok: false,
      error: new RangeError(
        'Crisis thresholds must be positive and strictly increasing.'
      ),
    };
  return { ok: true, value: /** @type {CrisisThresholds} */ (value) };
}

/**
 * Parse a clock without changing identity on an ignored event.
 * @param {unknown} input Saved state.
 * @returns {{ok:true,value:CrisisClock}|{ok:false,error:Error}} Consistent clock or a state error.
 */
function parseClock(input) {
  const value = clockRecord(input);
  if (!value)
    return { ok: false, error: new TypeError('A crisis clock is required.') };
  const thresholds = parseThresholds(value.thresholds);
  if (!thresholds.ok) return thresholds;
  const time = value.elapsedMinutes;
  if (
    !finite(time) ||
    time < 0 ||
    time > thresholds.value.aftermathAtMinutes ||
    value.stage !== stageAt(time, thresholds.value)
  )
    return {
      ok: false,
      error: new RangeError('Crisis clock state is inconsistent.'),
    };
  return { ok: true, value: /** @type {CrisisClock} */ (value) };
}

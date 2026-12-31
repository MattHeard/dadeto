/** @typedef {{urgentAtMinutes: number, surgeAtMinutes: number, aftermathAtMinutes: number}} CrisisThresholds */
/** @typedef {{elapsedMinutes: number, stage: ReturnType<typeof stageAt>, thresholds: CrisisThresholds}} CrisisClock */

/**
 * Apply the duration of a world action to a consistent clock.
 * @param {CrisisClock} clock Current episode clock.
 * @param {number} elapsedGameMinutes Positive duration.
 * @returns {CrisisClock} Clock capped at the end of the crisis.
 */
export function advanceWorldTime(clock, elapsedGameMinutes) {
  if (clock.stage === 'aftermath') return clock;
  const elapsedMinutes = Math.min(
    clock.thresholds.aftermathAtMinutes,
    clock.elapsedMinutes + elapsedGameMinutes
  );
  return {
    ...clock,
    elapsedMinutes,
    stage: stageAt(elapsedMinutes, clock.thresholds),
    thresholds: { ...clock.thresholds },
  };
}

/**
 * Resolve the currently reached deterministic hazard stage.
 * @param {number} elapsedMinutes Current in-game time since the crisis began.
 * @param {CrisisThresholds} thresholds Authored stage boundaries.
 * @returns {'rising'|'urgent'|'surge'|'aftermath'} Current stage.
 */
export function stageAt(elapsedMinutes, thresholds) {
  if (elapsedMinutes >= thresholds.aftermathAtMinutes) return 'aftermath';
  if (elapsedMinutes >= thresholds.surgeAtMinutes) return 'surge';
  if (elapsedMinutes >= thresholds.urgentAtMinutes) return 'urgent';
  return 'rising';
}

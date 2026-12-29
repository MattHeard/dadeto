/** @typedef {import('../../../../../types/allow-effects').AllowEffects} AllowEffects */
/**
 * Bind platform defaults before entering the simulator's startup boundary.
 * @template {object} Options
 * @template Result
 * @param {(permission: AllowEffects, options: Options) => Promise<Result>} createSimulator Permission-first constructor.
 * @param {Options} defaults Local platform adapters.
 * @param {import('../../../../../types/allow-effects').AllowEffectsBoundary} bindEffectBoundary Startup invocation boundary.
 * @returns {(options?: Partial<Options>) => Promise<Result>} Configured simulator constructor.
 */
export function createSimulatorHandle(
  createSimulator,
  defaults,
  bindEffectBoundary
) {
  return options =>
    bindEffectBoundary(permission =>
      createSimulator(permission, { ...options, ...defaults })
    );
}

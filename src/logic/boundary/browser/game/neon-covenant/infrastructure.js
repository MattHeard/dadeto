import { INFRASTRUCTURE } from '../../../../core/browser/game/neon-covenant/infrastructure.js';

/**
 * Read one bounded integer count for every authored equipment option.
 * @param {unknown} raw Equipment section of a portable campaign.
 * @returns {{ok: true, value: Record<string, number>} | {ok: false, error: 'equipment'}} Parsed counts or a rejected save section.
 */
export function parseInfrastructure(raw) {
  const failure = /** @type {const} */ ({ ok: false, error: 'equipment' });
  if (typeof raw !== 'object' || raw === null) return failure;
  const entries = Object.entries(raw);
  if (entries.length !== Object.keys(INFRASTRUCTURE).length) return failure;
  /** @type {Record<string, number>} */
  const counts = {};
  for (const [id, count] of entries) {
    if (
      !Object.hasOwn(INFRASTRUCTURE, id) ||
      !Number.isInteger(count) ||
      count < 0 ||
      count > INFRASTRUCTURE[id].limit
    )
      return failure;
    counts[id] = count;
  }
  return { ok: true, value: counts };
}

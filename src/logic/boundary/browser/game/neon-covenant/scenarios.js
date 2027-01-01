import { SCENARIOS } from '../../../../core/browser/game/neon-covenant/scenarios.js';
/** @typedef {import('../../../../core/browser/game/neon-covenant/scenarios.js').Scenario} Scenario */

/**
 * Read optional campaign progress against the authored objective and deadline.
 * @param {unknown} raw Saved lab.
 * @returns {{ok:true,value:Scenario|undefined}|{ok:false,error:'scenario'}} Rebuilt progress, standard campaign, or invalid scenario.
 */
export function parseScenario(raw) {
  const failure = /** @type {const} */ ({ ok: false, error: 'scenario' });
  if (!raw || typeof raw !== 'object') return failure;
  const { scenario } = /** @type {{scenario?:Scenario}} */ (raw);
  if (scenario === undefined) return { ok: true, value: undefined };
  if (!scenario) return failure;
  const { id, status, settled, startedAt, objective } = scenario;
  if (
    typeof id !== 'string' ||
    !Object.hasOwn(SCENARIOS, id) ||
    !['active', 'success', 'failed'].includes(status) ||
    !Number.isInteger(settled) ||
    settled < 0 ||
    settled > SCENARIOS[id].deadline ||
    startedAt !== 1 ||
    objective !== SCENARIOS[id].objective
  )
    return failure;
  return { ok: true, value: { id, status, settled, startedAt, objective } };
}

import { createIncidentChains } from '../../../../core/browser/game/neon-covenant/incidents.js';
/** @typedef {import('../../../../core/browser/game/neon-covenant/incidents.js').History} History */

/**
 * Reconstruct only consistent episodes so a forged charge cannot prevent remediation.
 * @param {unknown} raw Saved lab.
 * @returns {{ok:true,value:History}|{ok:false,error:'incident'}} Rebuilt ledger or malformed incident history.
 */
export function parseIncidentChains(raw) {
  const lab = /** @type {History|null} */ (raw);
  const failure = /** @type {const} */ ({ ok: false, error: 'incident' });
  if (!lab?.incidentChains) return failure;
  const { incidentGrace, lastIncidentCost } = lab;
  const incidentChains = createIncidentChains();
  const ids = Object.keys(incidentChains);
  if (
    Object.keys(lab.incidentChains).length !== ids.length ||
    !Number.isInteger(incidentGrace) ||
    incidentGrace < 0 ||
    incidentGrace > 2 ||
    !Number.isFinite(lastIncidentCost) ||
    lastIncidentCost < 0
  )
    return failure;
  for (const id of ids) {
    const chain = lab.incidentChains[id];
    if (!chain) return failure;
    const { stage, charged, warnedAt, episodes } = chain;
    if (
      !['clear', 'warning', 'intervention', 'incident', 'recovery'].includes(
        stage
      ) ||
      typeof charged !== 'boolean' ||
      (stage === 'clear' && charged) ||
      (stage === 'incident' && !charged) ||
      (charged && episodes === 0) ||
      !Number.isInteger(warnedAt) ||
      warnedAt < 0 ||
      !Number.isInteger(episodes) ||
      episodes < 0
    )
      return failure;
    incidentChains[id] = { stage, charged, warnedAt, episodes };
  }
  return {
    ok: true,
    value: { incidentChains, incidentGrace, lastIncidentCost },
  };
}

/**
 * Resolve an incident response before it can spend attention or cash.
 * @param {unknown} id Command argument.
 * @returns {{ok:true,value:'evaluation'|'heat'|'rights'|'support'}|{ok:false,error:'Unknown incident response.'}} Authored response or command error.
 */
export function parseIncidentOrder(id) {
  if (
    id === 'evaluation' ||
    id === 'heat' ||
    id === 'rights' ||
    id === 'support'
  )
    return { ok: true, value: id };
  return { ok: false, error: 'Unknown incident response.' };
}

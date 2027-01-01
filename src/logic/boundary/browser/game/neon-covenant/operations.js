import { createDeployments } from '../../../../core/browser/game/neon-covenant/operations.js';
import {
  DEPLOYMENT_PROFILES,
  OPERATING_RULES,
} from '../../../../core/browser/game/neon-covenant/operationsContent.js';
import { parsePrograms } from './research.js';
import { parseEvaluations } from './evaluation.js';

/** @typedef {import('../../../../core/browser/game/neon-covenant/operations.js').Fleet} Fleet */
/** @typedef {import('../../../../core/browser/game/neon-covenant/operations.js').ServiceOrder} ServiceOrder */
/** @typedef {{lab?:{rulesVersion:number,deployed:string[],deployments?:Fleet['deployments']},toast?:string}} Campaign */

/**
 * Decode an authored service operation before charging credits.
 * @param {unknown} command Controller command.
 * @returns {{ok:true,value:ServiceOrder}|{ok:false,error:string}} Parsed operation or rejection.
 */
export function parseDeploymentOrder(command) {
  const failure = /** @type {const} */ ({
    ok: false,
    error: 'Unknown service operation.',
  });
  if (typeof command !== 'string') return failure;
  const [kind, verb, id, extra] = command.split(':');
  if (
    kind !== 'service' ||
    extra !== undefined ||
    (verb !== 'maintain' && verb !== 'triage') ||
    !Object.hasOwn(DEPLOYMENT_PROFILES, id)
  )
    return failure;
  return { ok: true, value: { verb, id } };
}

/**
 * Rebuild service records without granting users to unreleased programs.
 * @param {unknown} raw Portable campaign ledger.
 * @returns {{ok:true,value:Fleet}|{ok:false,error:'deployment'}} Parsed cohorts or invalid release history.
 */
export function parseDeployments(raw) {
  const lab = /** @type {Fleet|null} */ (raw);
  const failure = /** @type {const} */ ({ ok: false, error: 'deployment' });
  if (!Array.isArray(lab?.deployed) || !lab.deployments) return failure;
  const released = new Set(lab.deployed);
  const ids = Object.keys(DEPLOYMENT_PROFILES);
  if (
    released.size !== lab.deployed.length ||
    Object.keys(lab.deployments).length !== ids.length
  )
    return failure;
  for (const id of released)
    if (typeof id !== 'string' || !Object.hasOwn(DEPLOYMENT_PROFILES, id))
      return failure;
  /** @type {Fleet['deployments']} */
  const deployments = {};
  for (const id of ids) {
    const service = lab.deployments[id];
    if (!service) return failure;
    const { adoption, maintenance, backlog } = service;
    if (
      ![adoption, maintenance, backlog].every(
        value => Number.isInteger(value) && value >= 0
      ) ||
      adoption > 100 ||
      maintenance > 100 ||
      backlog > OPERATING_RULES.backlogLimit
    )
      return failure;
    if (
      !released.has(id) &&
      (adoption !== 0 || maintenance !== 100 || backlog !== 0)
    )
      return failure;
    deployments[id] = { adoption, maintenance, backlog };
  }
  const fleet = { deployed: [...released], deployments };
  return { ok: true, value: fleet };
}

/**
 * Preserve inherited releases and all historical accounting under current service rules.
 * @param {Campaign} state Rules-4 campaign.
 * @returns {Campaign} Rules-5 campaign or untouched invalid/current candidate.
 */
export function migrateDeployments(state) {
  if (
    state.lab?.rulesVersion !== 4 ||
    !parsePrograms(state.lab).ok ||
    !parseEvaluations(state.lab).ok ||
    !Array.isArray(state.lab.deployed)
  )
    return state;
  const upgraded = {
    ...state,
    toast:
      'Operating ledger upgraded. Existing releases retain full adoption; balances and original backup are preserved. New service requires capacity and maintenance.',
    lab: {
      ...state.lab,
      rulesVersion: 5,
      deployments: createDeployments(state.lab),
    },
  };
  return parseDeployments(upgraded.lab).ok ? upgraded : state;
}

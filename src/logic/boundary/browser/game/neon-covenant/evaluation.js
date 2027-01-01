import { EVALUATION_CASES } from '../../../../core/browser/game/neon-covenant/evaluationContent.js';
import { researchOptions } from '../../../../core/browser/game/neon-covenant/research.js';
import {
  createEvaluations,
  inputs,
} from '../../../../core/browser/game/neon-covenant/evaluation.js';
import { parsePrograms } from './research.js';

/** @typedef {import('../../../../core/browser/game/neon-covenant/evaluation.js').Evidence} Evidence */
/** @typedef {import('../../../../core/browser/game/neon-covenant/evaluation.js').TestOrder} TestOrder */
/** @typedef {ReturnType<typeof createEvaluations>} Logs */
/** @typedef {{lab?:{rulesVersion:number,research:Record<string,number>,evaluated:Record<string,number>,data:string,evaluations?:Logs,testingBudget?:number},toast?:string}} Campaign */

/**
 * Decode a controller request for an authored evaluation case.
 * @param {string} focus Active project.
 * @param {string} command Submitted command.
 * @returns {{ok:true,value:TestOrder}|{ok:false,error:string}} Operation or rejection.
 */
export function parseEvaluationOrder(focus, command) {
  const [kind, verb, id, extra] = command.split(':');
  if (
    kind !== 'test' ||
    extra !== undefined ||
    (verb !== 'probe' && verb !== 'investigate' && verb !== 'fix') ||
    !Object.hasOwn(EVALUATION_CASES[focus], id)
  )
    return { ok: false, error: 'Unknown evaluation operation.' };
  return { ok: true, value: { verb, id } };
}

/**
 * Preserve every historical ledger field while reconstructing honest evidence.
 * @param {Campaign} state Rules-3 or earlier migrated state.
 * @returns {Campaign} Rules-4 state, or untouched current candidate.
 */
export function migrateEvaluations(state) {
  const source = state.lab;
  if (source?.rulesVersion !== 3) return state;
  const parsed = parsePrograms(source);
  if (
    !parsed.ok ||
    !Object.keys(EVALUATION_CASES).every(id =>
      Number.isFinite(source.evaluated?.[id])
    )
  )
    return state;
  const lab = {
    ...source,
    programs: parsed.value,
    rulesVersion: 4,
    testingBudget: 6,
    evaluations: createEvaluations(),
  };
  for (const project of Object.keys(EVALUATION_CASES)) {
    if (
      lab.research[project] > 0 &&
      lab.evaluated[project] >= lab.research[project]
    ) {
      for (const id of Object.keys(EVALUATION_CASES[project])) {
        lab.evaluations[project][id] = {
          checkpoint: lab.research[project],
          inputs: inputs(lab, project, id),
          status: 'pass',
        };
      }
    }
  }
  return {
    ...state,
    lab,
    toast:
      'Sable upgraded the test ledger. Historical sign-offs preserved; new work uses representative probes.',
  };
}

/**
 * Recover one case result while allowing evidence from older checkpoints.
 * @param {unknown} raw Saved log entry.
 * @param {string} project Authored project.
 * @param {string} id Case name.
 * @param {number} progress Current research checkpoint.
 * @returns {Evidence|null|undefined} Historical result, untested case or invalid record.
 */
function readEvidence(raw, project, id, progress) {
  if (raw === null) return null;
  const entry = /** @type {Evidence|undefined} */ (raw);
  if (!entry) return undefined;
  const { checkpoint, status, inputs: recorded } = entry;
  const keys = EVALUATION_CASES[project][id].dependencies;
  if (
    !Number.isFinite(checkpoint) ||
    checkpoint <= 0 ||
    !(checkpoint <= progress) ||
    !['pass', 'finding', 'investigated', 'retest'].includes(status) ||
    !recorded ||
    Object.keys(recorded).length !== keys.length
  )
    return undefined;
  /** @type {Record<string,string|number>} */
  const values = {};
  for (const key of keys) {
    const value = recorded[key];
    if (key === 'progress') {
      if (value !== checkpoint) return undefined;
    } else if (
      typeof value !== 'string' ||
      (key === 'data'
        ? !['licensed', 'scraped'].includes(value)
        : !Object.hasOwn(researchOptions(project, key), value))
    )
      return undefined;
    values[key] = value;
  }
  return { checkpoint, status, inputs: values };
}

/**
 * Parse a complete case log and the remaining testing capacity.
 * @param {unknown} raw Portable ledger.
 * @returns {{ok:true,value:{testingBudget:number,evaluations:Logs}}|{ok:false,error:'evaluation'}} Reconstructed case logs or a save error.
 */
export function parseEvaluations(raw) {
  const lab =
    /** @type {{testingBudget:number,evaluations:Logs,research?:Record<string,number>}|null} */ (
      raw
    );
  const failure = /** @type {const} */ ({ ok: false, error: 'evaluation' });
  if (
    !lab ||
    !Number.isInteger(lab.testingBudget) ||
    lab.testingBudget < 0 ||
    lab.testingBudget > 6 ||
    !lab.evaluations
  )
    return failure;
  const evaluations = createEvaluations();
  const projects = Object.keys(evaluations);
  if (Object.keys(lab.evaluations).length !== projects.length) return failure;
  for (const project of projects) {
    const log = lab.evaluations[project];
    const cases = Object.keys(evaluations[project]);
    if (!log || Object.keys(log).length !== cases.length) return failure;
    for (const id of cases) {
      const result = readEvidence(
        log[id],
        project,
        id,
        lab.research?.[project] ?? 0
      );
      if (result === undefined) return failure;
      evaluations[project][id] = result;
    }
  }
  return { ok: true, value: { testingBudget: lab.testingBudget, evaluations } };
}

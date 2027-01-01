import { LAB_CONTENT } from '../../../../core/browser/game/neon-covenant/content.js';
import {
  createPrograms,
  earned,
  researchOptions,
} from '../../../../core/browser/game/neon-covenant/research.js';

/** @typedef {import('../../../../core/browser/game/neon-covenant/research.js').Program} Program */
/** @typedef {import('../../../../core/browser/game/neon-covenant/research.js').Option} Option */

/**
 * Resolve a controller order against the active project's own catalogue.
 * @param {string} focus Active project.
 * @param {string} command Controller order routed to configuration.
 * @returns {{ok:true,value:{axis:string,value:string,option:Option}}|{ok:false,error:string}} Setting or rejection message.
 */
export function parseConfiguration(focus, command) {
  const parts = command.split(':');
  const [, axis, value] = parts;
  const options = researchOptions(focus, axis);
  if (parts.length !== 3 || !Object.hasOwn(options, value))
    return { ok: false, error: 'Unknown program setting. Order rejected.' };
  return { ok: true, value: { axis, value, option: options[value] } };
}

/**
 * Recover one program from its progress and authored settings.
 * @param {string} id Project identifier.
 * @param {unknown} raw Saved settings and milestone names.
 * @param {number} progress Saved training progress.
 * @returns {Program|null} Canonical program or rejection.
 */
function readProgram(id, raw, progress) {
  const program = /** @type {Partial<Program>|null} */ (raw);
  if (
    !Number.isFinite(progress) ||
    progress < 0 ||
    !program?.settings ||
    Object.keys(program.settings).length !== 4
  )
    return null;
  /** @type {Record<string,string>} */
  const settings = {};
  for (const axis of ['size', 'hosting', 'specialization', 'oversight']) {
    const key = program.settings[axis];
    if (
      typeof key !== 'string' ||
      !Object.hasOwn(researchOptions(id, axis), key)
    )
      return null;
    settings[axis] = key;
  }
  const milestones = earned(id, progress);
  const saved = program.milestones;
  if (
    !Array.isArray(saved) ||
    saved.length !== milestones.length ||
    milestones.some((name, index) => saved[index] !== name)
  )
    return null;
  return { settings, milestones };
}

/**
 * Parse a complete set of independently configured research programs.
 * @param {unknown} raw Saved ledger.
 * @returns {{ok:true,value:Record<string,Program>}|{ok:false,error:'programs'}} Reconstructed records or a save error.
 */
export function parsePrograms(raw) {
  const lab =
    /** @type {{programs?:Record<string,unknown>,research?:Record<string,number>}|null} */ (
      raw
    );
  const failure = /** @type {const} */ ({ ok: false, error: 'programs' });
  const ids = Object.keys(LAB_CONTENT.projects);
  if (
    !lab?.programs ||
    Object.keys(lab.programs).length !== ids.length ||
    !lab.research
  )
    return failure;
  /** @type {Record<string,Program>} */
  const value = {};
  for (const id of ids) {
    const program = readProgram(id, lab.programs[id], lab.research[id]);
    if (!program) return failure;
    value[id] = program;
  }
  return { ok: true, value };
}

/** @typedef {{lab?:{rulesVersion:number,research:Record<string,number>,programs?:Record<string,Program>},toast?:string}} Campaign */

/**
 * Upgrade rules-2 programs without altering money, checkpoints or deployment.
 * @param {Campaign} state Personnel/incident-migrated campaign.
 * @returns {Campaign} Upgraded campaign or untouched current candidate.
 */
export function migratePrograms(state) {
  if (state.lab?.rulesVersion !== 2) return state;
  return {
    ...state,
    lab: { ...state.lab, rulesVersion: 3, programs: createPrograms(state.lab) },
    toast:
      'Program settings upgraded. Progress and ledger preserved; original slot backed up.',
  };
}

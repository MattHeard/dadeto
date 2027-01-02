import { createPlanning } from '../../../../core/browser/game/neon-covenant/planning.js';
import { INFRASTRUCTURE } from '../../../../core/browser/game/neon-covenant/infrastructure.js';
import { researchOptions } from '../../../../core/browser/game/neon-covenant/research.js';

/** @typedef {import('../../../../core/browser/game/neon-covenant/planning.js').Inverse} Inverse */
/** @typedef {import('../../../../core/browser/game/neon-covenant/planning.js').Lab} Lab */
/** @typedef {import('../../../../core/browser/game/neon-covenant/planning.js').DraftResult} DraftResult */
/** @typedef {{lab?:{rulesVersion:number,planning?:Lab['planning']},toast?:string}} Campaign */

const roles = ['research', 'service', 'safety'];

/**
 * Extract reversible fields before management executes a controller command.
 * @param {Lab} lab Current ledger.
 * @param {string} command Selected controller command.
 * @returns {Inverse|undefined} Undo record for a draftable operation.
 */
export function parseDraftCommand(lab, command) {
  const [kind, key, target, extra] = command.split(':');
  if (
    kind === 'infra' &&
    target === undefined &&
    Object.hasOwn(INFRASTRUCTURE, key)
  )
    return {
      kind: 'infrastructure',
      id: key,
      countBefore: lab.infrastructure[key],
    };
  if (extra !== undefined) return undefined;
  if (kind === 'assign' && roles.includes(target)) {
    const person = lab.employees.find(entry => entry.id === key);
    if (person)
      return {
        kind: 'assignment',
        employee: key,
        from: person.role,
        to: /** @type {import('../../../../core/browser/game/neon-covenant/planning.js').Role} */ (
          target
        ),
      };
  }
  if (kind === 'configure') {
    const project = lab.focus;
    const from = lab.programs[project].settings[key];
    if (from !== target && Object.hasOwn(researchOptions(project, key), target))
      return {
        kind: 'configuration',
        project,
        axis: key,
        from,
        to: target,
        previousEvaluation: lab.evaluated[project],
      };
  }
  return undefined;
}

/**
 * Recover each inverse against the fields that would exist after later refunds.
 * @param {unknown} raw Portable lab ledger.
 * @returns {DraftResult} Independent history, or atomic rejection.
 */
export function parsePlanning(raw) {
  const lab = /** @type {Lab|null} */ (raw);
  const failure = /** @type {const} */ ({ ok: false, error: 'planning' });
  if (!lab?.planning || Object.keys(lab.planning).length !== 1) return failure;
  const { orders } = lab.planning;
  if (!Array.isArray(orders) || orders.length > 6) return failure;
  const history = createPlanning();
  if (!orders.length) return { ok: true, value: history };
  if (!lab.programs || !lab.infrastructure || !Array.isArray(lab.employees))
    return failure;
  const roster = new Map(
    lab.employees.map(person => [person?.id, person?.role])
  );
  /** @type {Map<string,string>} */
  const settings = new Map();
  const counts = { ...lab.infrastructure };
  const capacity = { compute: lab.compute, cooling: lab.cooling };
  for (const entry of [...orders].reverse()) {
    if (!entry) return failure;
    const fields = Object.keys(entry).length;
    if (entry.kind === 'assignment') {
      const { employee, from, to } = entry;
      if (
        fields !== 4 ||
        typeof employee !== 'string' ||
        !roles.includes(from) ||
        !roles.includes(to) ||
        roster.get(employee) !== to
      )
        return failure;
      roster.set(employee, from);
    } else if (entry.kind === 'configuration') {
      const { project, axis, from, to, previousEvaluation } = entry;
      if (
        fields !== 6 ||
        !['atlas', 'ghost', 'lumen'].includes(project) ||
        typeof axis !== 'string' ||
        typeof from !== 'string' ||
        typeof to !== 'string' ||
        !Number.isFinite(previousEvaluation)
      )
        return failure;
      const options = researchOptions(project, axis);
      const key = `${project}:${axis}`;
      const current =
        settings.get(key) ?? lab.programs[project]?.settings?.[axis];
      if (
        !Object.hasOwn(options, from) ||
        !Object.hasOwn(options, to) ||
        current !== to
      )
        return failure;
      settings.set(key, from);
    } else if (entry.kind === 'infrastructure') {
      const { id, countBefore } = entry;
      if (
        fields !== 3 ||
        typeof id !== 'string' ||
        !Object.hasOwn(INFRASTRUCTURE, id) ||
        !Number.isInteger(countBefore)
      )
        return failure;
      const option = INFRASTRUCTURE[id];
      if (counts[id] !== countBefore + 1 || countBefore >= option.limit)
        return failure;
      counts[id] = countBefore;
      for (const resource of /** @type {const} */ (['compute', 'cooling'])) {
        if (!(capacity[resource] >= option[resource])) return failure;
        capacity[resource] -= option[resource];
      }
    } else return failure;
    history.orders.unshift({ ...entry });
  }
  return { ok: true, value: history };
}

/**
 * Upgrade a rules-ten campaign without inventing draft purchases.
 * @param {Campaign} state Saved campaign.
 * @returns {Campaign} Current campaign or untouched candidate.
 */
export function migratePlanning(state) {
  if (state.lab?.rulesVersion !== 10) return state;
  return {
    ...state,
    lab: { ...state.lab, rulesVersion: 11, planning: createPlanning() },
    toast: 'Planning Desk unlocked. Existing campaign decisions are preserved.',
  };
}

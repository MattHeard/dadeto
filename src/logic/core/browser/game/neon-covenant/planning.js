import { INFRASTRUCTURE } from './infrastructure.js';
import { researchOptions } from './research.js';

/**
 * @typedef {'research'|'safety'|'service'} Role
 * @typedef {{kind:'assignment',employee:string,from:Role,to:Role}} Assignment
 * @typedef {{kind:'configuration',project:string,axis:string,from:string,to:string,previousEvaluation:number}} Configuration
 * @typedef {{kind:'infrastructure',id:string,countBefore:number}} Installation
 * @typedef {Assignment|Configuration|Installation} Inverse
 * @typedef {{orders:Inverse[]}} Planning
 * @typedef {{focus:string,employees:{id:string,role:Role}[],teams:Record<Role,number>,programs:Record<string,{settings:Record<string,string>}>,evaluated:Record<string,number>,infrastructure:Record<string,number>,compute:number,cooling:number,cash:number,decisions:number,planning:Planning}} Lab
 * @typedef {{lab:Lab,toast?:string}} Campaign
 * @typedef {{ok:true,value:Planning}|{ok:false,error:'planning'}} DraftResult
 */

/**
 * Start a shift without any reversible spending.
 * @returns {Planning} Empty history.
 */
export function createPlanning() {
  return { orders: [] };
}

/**
 * Record an inverse only when management charged one decision for the order.
 * @param {Lab} before Ledger before execution.
 * @param {Campaign} applied Management result.
 * @param {Inverse|undefined} inverse Reversible fields, absent for permanent decisions.
 * @returns {Campaign} Applied state with any new draft appended.
 */
export function recordDraft(before, applied, inverse) {
  if (!inverse || applied.lab.decisions !== before.decisions - 1)
    return applied;
  const planning = { orders: [...before.planning.orders, inverse] };
  return { ...applied, lab: { ...applied.lab, planning } };
}

/**
 * Restore the affected fields, preserving permanent decisions made in between.
 * @param {Lab} lab Current ledger.
 * @param {Inverse} inverse Checked draft entry.
 * @returns {Lab} Updated ledger with one attention point refunded.
 */
function refund(lab, inverse) {
  const next = { ...lab, decisions: Math.min(6, lab.decisions + 1) };
  if (inverse.kind === 'assignment') {
    const teams = { ...lab.teams };
    teams[inverse.to]--;
    teams[inverse.from]++;
    next.teams = teams;
    next.employees = lab.employees.map(person =>
      person.id === inverse.employee
        ? { ...person, role: inverse.from }
        : person
    );
  } else if (inverse.kind === 'configuration') {
    const { project, axis, from, to, previousEvaluation } = inverse;
    const program = lab.programs[project];
    next.cash += researchOptions(project, axis)[to].cost;
    next.programs = {
      ...lab.programs,
      [project]: {
        ...program,
        settings: { ...program.settings, [axis]: from },
      },
    };
    if (lab.evaluated[project] === 0)
      next.evaluated = { ...lab.evaluated, [project]: previousEvaluation };
  } else {
    const option = INFRASTRUCTURE[inverse.id];
    next.cash += option.cost;
    next.infrastructure = {
      ...lab.infrastructure,
      [inverse.id]: inverse.countBefore,
    };
    next.compute -= option.compute;
    next.cooling -= option.cooling;
  }
  return next;
}

/**
 * Refund one order or the entire verified stack, newest first.
 * @param {Campaign} state Current campaign.
 * @param {DraftResult} history Result of checking the complete stack.
 * @param {'undo'|'clear'} action Planning Desk selection.
 * @returns {Campaign} Updated campaign or unchanged ledger with an explanation.
 */
export function rollbackDraft(state, history, action) {
  if (!history.ok)
    return {
      ...state,
      toast: 'Planning history is invalid; nothing was changed.',
    };
  const { orders } = history.value;
  const clear = action === 'clear';
  if (!orders.length)
    return {
      ...state,
      toast: clear ? 'The planning draft is empty.' : 'No draft order to undo.',
    };
  const keep = clear ? 0 : orders.length - 1;
  const lab = orders.slice(keep).reduceRight(refund, state.lab);
  lab.planning = { orders: orders.slice(0, keep) };
  const toast = clear
    ? `Cleared ${orders.length} draft orders; their prices and attention were returned.`
    : `Undid ${orders[keep].kind} order. Its price and attention were returned.`;
  return { ...state, lab, toast };
}

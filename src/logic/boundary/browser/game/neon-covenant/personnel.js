import { PERSONNEL } from '../../../../core/browser/game/neon-covenant/staffProfiles.js';
import { createIncidentChains } from '../../../../core/browser/game/neon-covenant/incidents.js';
import {
  FOUNDERS,
  legacyPersonnel,
  personnelTeams,
} from '../../../../core/browser/game/neon-covenant/personnel.js';
/** @typedef {import('../../../../core/browser/game/neon-covenant/personnel.js').Employee} Employee */
/** @typedef {import('../../../../core/browser/game/neon-covenant/personnel.js').StaffOrder} StaffOrder */
/** @typedef {{teams:Record<string,number> & ReturnType<typeof personnelTeams>,morale:number,hired:number,employees?:Employee[],rulesVersion?:number}} Lab */
/** @typedef {{lab?:Lab,toast?:string}} Save */

/**
 * Decode a staffing action selected at the console.
 * @param {string} command Controller input.
 * @returns {{ok:true,value:StaffOrder}|{ok:false,error:string}} Staffing action or rejection.
 */
export function parseStaffOrder(command) {
  const [kind, id, role] = command.split(':');
  if (kind === 'hire') {
    if (!Object.hasOwn(PERSONNEL, id) || FOUNDERS.includes(id))
      return {
        ok: false,
        error: 'Choose a named recruit at the staff console.',
      };
    return { ok: true, value: { kind, id } };
  }
  if (
    kind === 'assign' &&
    (role === 'research' || role === 'safety' || role === 'service')
  )
    return { ok: true, value: { kind, id, role } };
  return { ok: false, error: 'Choose an employee and a valid team.' };
}

/**
 * Read a complete payroll and reconcile team counts with named staff.
 * @param {unknown} raw Saved lab.
 * @returns {{ok:true,value:Employee[]}|{ok:false,error:'personnel'}} Parsed staff or invalid roster.
 */
export function parsePersonnel(raw) {
  const lab = /** @type {Lab|null} */ (raw);
  const failure = /** @type {const} */ ({ ok: false, error: 'personnel' });
  if (
    !lab ||
    !Number.isInteger(lab.rulesVersion) ||
    !(Number(lab.rulesVersion) >= 1 && Number(lab.rulesVersion) <= 11) ||
    !Array.isArray(lab.employees)
  )
    return failure;
  const ids = new Set();
  const employees = [];
  for (const person of lab.employees) {
    if (
      !person ||
      typeof person.id !== 'string' ||
      ids.has(person.id) ||
      typeof person.name !== 'string' ||
      typeof person.specialty !== 'string' ||
      !['research', 'safety', 'service'].includes(person.role) ||
      person.wage !== 3 ||
      !Number.isFinite(person.relationship) ||
      ![person.fatigue, person.morale].every(
        score => Number.isFinite(score) && score >= 0 && score <= 100
      )
    )
      return failure;
    ids.add(person.id);
    employees.push({ ...person });
  }
  const totals = personnelTeams(employees);
  if (
    lab.hired !== employees.length ||
    Object.entries(totals).some(([role, count]) => lab.teams?.[role] !== count)
  )
    return failure;
  return { ok: true, value: employees };
}
/**
 * Upgrade only unversioned ledgers; invalid inputs remain invalid for validation.
 * @param {Save} state Portable campaign.
 * @returns {Save} Migrated state or original candidate.
 */
export function migratePersonnel(state) {
  const lab = state.lab;
  if (lab?.rulesVersion === 1 && parsePersonnel(lab).ok)
    return {
      ...state,
      lab: createUpgradedPersonnelLab(lab, {
        incidentGrace: 2,
        introductionComplete: true,
        remoteAdministration: true,
      }),
      toast:
        'Incident rules upgraded. Ledger preserved; two protected settlements. Original slot backed up.',
    };
  if (!lab || Object.hasOwn(lab, 'rulesVersion')) return state;
  if (
    !lab.teams ||
    !['research', 'safety', 'service'].every(
      role =>
        Number.isInteger(lab.teams[role]) &&
        lab.teams[role] >= 0 &&
        lab.teams[role] <= 100
    )
  )
    return state;
  if (
    Object.values(lab.teams).reduce((sum, count) => sum + count, 0) !==
    lab.hired
  )
    return state;
  const migrated = createUpgradedPersonnelLab(lab, {
    employees: legacyPersonnel(lab),
    introductionComplete: true,
    remoteAdministration: true,
    incidentGrace: 2,
  });
  return {
    ...state,
    lab: migrated,
    toast:
      'Save upgraded. Ledger preserved; original slot backed up. X: lab menu.',
  };
}

/**
 * Add the current incident-rule fields before migration-specific fields.
 * @param {Lab} lab Existing campaign ledger.
 * @param {{employees?:Employee[],incidentGrace:number,introductionComplete:boolean,remoteAdministration:boolean}} fields Ordered fields specific to the migration path.
 * @returns {Lab & {incidentChains:ReturnType<typeof createIncidentChains>,lastIncidentCost:number}} Upgraded personnel ledger.
 */
function createUpgradedPersonnelLab(lab, fields) {
  return {
    ...lab,
    rulesVersion: 2,
    incidentChains: createIncidentChains(),
    lastIncidentCost: 0,
    ...fields,
  };
}

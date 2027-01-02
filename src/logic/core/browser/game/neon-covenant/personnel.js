import { incidentThoughts } from './incidents.js';
import { deploymentForecast } from './operations.js';
import { PERSONNEL } from './staffProfiles.js';
/** @typedef {import('./staffProfiles.js').StaffProfile} Profile */
/** @typedef {Profile & {id:string,fatigue:number,morale:number,relationship:number}} Employee */
/** @typedef {Record<Profile['role'],number>} Teams */
/** @typedef {{teams:Teams,hired:number,employees:Employee[],morale:number,cash:number}} Payroll */
/** @typedef {{kind:'hire',id:string}|{kind:'assign',id:string,role:Profile['role']}} StaffOrder */

/** @type {string[]} The four people on the inherited payroll. */
export const FOUNDERS = ['ada', 'jun', 'sable', 'ion'];

/**
 * Instantiate mutable personal state from an authored employee.
 * @param {string} id Employee identity.
 * @param {number} morale Inherited morale.
 * @returns {Employee} Persistent employee.
 */
function employee(id, morale) {
  return { id, ...PERSONNEL[id], fatigue: 0, morale, relationship: 0 };
}

/**
 * Start a roster with two researchers, one evaluator and one operator.
 * @returns {Employee[]} Independent employee records.
 */
export function createPersonnel() {
  return FOUNDERS.map(id => employee(id, 75));
}

/**
 * Count the actual people assigned to each operating team.
 * @param {Employee[]} employees Persistent roster.
 * @returns {Teams} Derived staffing totals.
 */
export function personnelTeams(employees) {
  const counts = /** @type {Teams} */ ({
    research: 0,
    safety: 0,
    service: 0,
  });
  for (const person of employees) counts[person.role]++;
  return counts;
}

/**
 * Generate actionable concerns from current conditions, never a random reroll.
 * @param {{data:string} & Parameters<typeof incidentThoughts>[0] & Parameters<typeof deploymentForecast>[0] & {teams:{safety:number}}} lab Lab ledger.
 * @param {Employee} person Employee to consult.
 * @returns {string[]} Current employee thoughts.
 */
export function employeeThoughts(lab, person) {
  const concerns = incidentThoughts(lab, person.id);
  if (person.fatigue >= 40)
    concerns.push(
      'I need recovery time. Protect a shift or arrange team rest.'
    );
  if (lab.cooling < lab.compute)
    concerns.push(
      'Cooling cannot serve every rack. Ask Ion about repairs before buying more compute.'
    );
  if (lab.data === 'scraped')
    concerns.push(
      'Who consented to this dataset? Switch to licensed data or resolve the rights complaint.'
    );
  if (!lab.teams.safety)
    concerns.push(
      'Nobody is evaluating our work. Assign someone to safety before release.'
    );
  const services = deploymentForecast(lab);
  if (services.supportDemand > services.supportCapacity)
    concerns.push(
      'Support is overloaded. Assign an operator before taking more users.'
    );
  if (!concerns.length)
    concerns.push(
      `My ${person.specialty} work has room to breathe. Thank you for listening.`
    );
  return concerns;
}

/**
 * Reconstruct legacy people to exactly match saved team counts and payroll.
 * @param {{teams:Teams,morale:number}} lab Legacy ledger.
 * @returns {Employee[]} Named roster preserving assignments.
 */
export function legacyPersonnel(lab) {
  /** @type {Employee[]} */ const people = [];
  const available = [...FOUNDERS];
  for (const role of /** @type {const} */ (['research', 'safety', 'service'])) {
    for (let index = 0; index < lab.teams[role]; index++) {
      const match =
        available.find(id => PERSONNEL[id].role === role) || available[0];
      const person = match
        ? employee(match, lab.morale)
        : legacyColleague(people.length, lab.morale, role);
      person.role = role;
      people.push(person);
      available.splice(available.indexOf(match), 1);
    }
  }
  return people;
}

/**
 * Preserve anonymous legacy hires without pretending they are new candidates.
 * @param {number} index Stable roster position.
 * @param {number} morale Legacy morale.
 * @param {Profile['role']} role Assigned team.
 * @returns {Employee} Migrated colleague.
 */
function legacyColleague(index, morale, role) {
  return {
    role,
    id: `legacy-${index}`,
    name: `Colleague ${index + 1}`,
    specialty: 'legacy lab operations',
    wage: 3,
    fatigue: 0,
    morale,
    relationship: 0,
  };
}

/**
 * Execute an explicit personnel order, leaving rejected orders untouched.
 * @param {Payroll} lab Mutable cloned ledger.
 * @param {StaffOrder} command Named assignment or candidate hire.
 * @returns {string} Director feedback.
 */
export function personnelOrder(lab, command) {
  const { kind, id } = command;
  if (kind === 'assign') return reassign(lab, id, command.role);
  const candidate = PERSONNEL[id];
  if (lab.employees.some(person => person.id === id))
    return 'This colleague already works here.';
  if (lab.cash < 18) return 'Need 18k credits. Order rejected.';
  lab.cash -= 18;
  lab.employees.push(employee(id, lab.morale));
  refreshTeams(lab);
  return `${candidate.name} hired: ${candidate.specialty}. Payroll +3k/shift.`;
}

/**
 * Assign a selected person, not an automatically chosen donor.
 * @param {Payroll} lab Mutable ledger.
 * @param {string} id Selected employee.
 * @param {Profile['role']} role Destination team.
 * @returns {string} Assignment feedback.
 */
function reassign(lab, id, role) {
  const person = lab.employees.find(entry => entry.id === id);
  if (!person) return 'Choose an employee and a valid team.';
  if (person.role === role) return `${person.name} already works in ${role}.`;
  person.role = role;
  refreshTeams(lab);
  return `${person.name} assigned to ${role}. Their specialty remains ${person.specialty}.`;
}

/**
 * Keep compatibility totals derived from the roster after a personnel order.
 * @param {Payroll} lab Mutable ledger.
 */
function refreshTeams(lab) {
  lab.teams = personnelTeams(lab.employees);
  lab.hired = lab.employees.length;
}

/**
 * Settle personal fatigue alongside the existing economic shift.
 * @param {{employees:Employee[],morale:number,policy:'balanced'|'sprint'|'careful'}} lab Mutable ledger.
 */
export function settlePersonnel(lab) {
  const strain = /** @type {Record<string, number>} */ ({
    balanced: 3,
    sprint: 10,
    careful: -8,
  })[lab.policy];
  for (const person of lab.employees) {
    person.fatigue = Math.max(0, Math.min(100, person.fatigue + strain));
    person.morale = lab.morale;
  }
}

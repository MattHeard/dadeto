/** @typedef {{name:string,role:'research'|'safety'|'service',specialty:string,wage:3}} StaffProfile */

/** @type {Record<string,StaffProfile>} Authored staff in console order. */
export const PERSONNEL = {
  ada: {
    name: 'Ada',
    role: 'research',
    specialty: 'clinical reliability',
    wage: 3,
  },
  jun: {
    name: 'Jun',
    role: 'research',
    specialty: 'language coverage',
    wage: 3,
  },
  sable: {
    name: 'Sable',
    role: 'safety',
    specialty: 'adversarial testing',
    wage: 3,
  },
  ion: {
    name: 'Ion',
    role: 'service',
    specialty: 'thermal engineering',
    wage: 3,
  },
  tess: { name: 'Tess', role: 'safety', specialty: 'data rights', wage: 3 },
  rafi: {
    name: 'Rafi',
    role: 'research',
    specialty: 'efficient models',
    wage: 3,
  },
  nell: { name: 'Nell', role: 'service', specialty: 'clinic support', wage: 3 },
  bao: {
    name: 'Bao',
    role: 'research',
    specialty: 'agent permissions',
    wage: 3,
  },
  kit: {
    name: 'Kit',
    role: 'service',
    specialty: 'hardware recovery',
    wage: 3,
  },
  ora: { name: 'Ora', role: 'safety', specialty: 'community review', wage: 3 },
};

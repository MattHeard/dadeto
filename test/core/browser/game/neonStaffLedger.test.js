import { expect, test } from '@jest/globals';
import {
  migratePersonnel,
  parsePersonnel,
  parseStaffOrder,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/personnel.js';
import {
  createPersonnel,
  personnelTeams,
  personnelOrder,
  settlePersonnel,
} from '../../../../src/logic/core/browser/game/neon-covenant/personnel.js';

test('named hires, reassignments and consecutive shifts preserve the payroll', () => {
  const employees = createPersonnel();
  const lab = {
    employees,
    teams: personnelTeams(employees),
    hired: 4,
    cash: 35,
    morale: 62,
    rulesVersion: 11,
  };
  const messages = [
    'hire:tess',
    'hire:tess',
    'hire:kit',
    'assign:ion:safety',
    'assign:ada:service',
  ].map(command => personnelOrder(lab, parseStaffOrder(command).value));
  const shifts = ['careful', 'sprint', 'balanced'].map(policy => {
    settlePersonnel({ ...lab, policy });
    expect(validPersonnel(lab)).toBe(true);
    return lab.employees.map(person => person.fatigue);
  });
  expect({ messages, shifts, lab }).toMatchSnapshot();
});

test('legacy team counts preserve unnamed staff through the incident upgrade', () => {
  const state = {
    lab: {
      teams: { research: 3, safety: 2, service: 1 },
      hired: 6,
      morale: 57,
    },
  };
  const upgraded = migratePersonnel(state);
  expect(upgraded).toMatchSnapshot();
  expect(state.lab).not.toHaveProperty('employees');
});

function validPersonnel(lab) {
  return parsePersonnel(lab).ok;
}

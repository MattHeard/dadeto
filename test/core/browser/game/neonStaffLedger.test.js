import { createLab } from '../../../../src/core/browser/game/neon-covenant/management.js';
import { createDeployments } from '../../../../src/logic/core/browser/game/neon-covenant/operations.js';
import { expect, test } from '@jest/globals';
import {
  migratePersonnel,
  parsePersonnel,
  parseStaffOrder,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/personnel.js';
import {
  employeeThoughts,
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
    expect(parsePersonnel(lab).ok).toBe(true);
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

test('only named recruits and recognized team assignments are offered', () => {
  for (const id of ['constructor', 'ada', 'jun', 'ion', 'sable', 'missing']) {
    expect(parseStaffOrder(`hire:${id}`)).toEqual({
      ok: false,
      error: 'Choose a named recruit at the staff console.',
    });
  }
  for (const command of [
    'assign:ada:finance',
    'other:ada:research',
    'other:ada:safety',
    'other:ada:service',
  ]) {
    expect(parseStaffOrder(command)).toEqual({
      ok: false,
      error: 'Choose an employee and a valid team.',
    });
  }
  for (const role of ['research', 'safety', 'service'])
    expect(parseStaffOrder(`assign:ada:${role}`)).toEqual({
      ok: true,
      value: { kind: 'assign', id: 'ada', role },
    });
  const lab = createLab();
  lab.cash = 18;
  const run = command => personnelOrder(lab, parseStaffOrder(command).value);
  expect(run('assign:missing:safety')).toBe(
    'Choose an employee and a valid team.'
  );
  expect(run('assign:ada:research')).toBe('Ada already works in research.');
  expect(run('hire:kit')).toContain('Kit hired');
  expect(lab.cash).toBe(0);
});

test('reconciles independent staff records with the payroll in every known version', () => {
  const lab = createLab();
  for (let rulesVersion = 1; rulesVersion <= 11; rulesVersion++) {
    const parsed = parsePersonnel({ ...lab, rulesVersion });
    expect(parsed).toEqual({ ok: true, value: lab.employees });
    expect(parsed.value[0]).not.toBe(lab.employees[0]);
  }
  const person = lab.employees[0];
  const invalid = raw =>
    expect(parsePersonnel(raw)).toEqual({ ok: false, error: 'personnel' });
  invalid(null);
  for (const changes of [
    { rulesVersion: 0 },
    { rulesVersion: 12 },
    { rulesVersion: 1.5 },
    { teams: null },
    { hired: 3 },
    { employees: {} },
    { employees: [person, person, ...lab.employees.slice(2)] },
  ])
    invalid({ ...lab, ...changes });
  for (const changes of [
    { id: 1 },
    { name: 2 },
    { specialty: 3 },
    { relationship: NaN },
    { wage: 4 },
    { role: 'other' },
    { fatigue: -1 },
    { fatigue: 101 },
    { morale: 101 },
    { morale: '45' },
  ])
    invalid({
      ...lab,
      employees: [{ ...person, ...changes }, ...lab.employees.slice(1)],
    });
  person.fatigue = 100;
  person.morale = 0;
  expect(parsePersonnel(lab).ok).toBe(true);
  settlePersonnel({ ...lab, policy: 'sprint' });
  expect(person.fatigue).toBe(100);
});

test('rejects invalid legacy totals and upgrades only supported saves', () => {
  const lab = createLab();
  for (const state of [
    {},
    { lab },
    { lab: { rulesVersion: 1 } },
    { lab: {} },
    { lab: { teams: { research: 1, safety: 0, service: 0 }, hired: 0 } },
  ])
    expect(migratePersonnel(state)).toBe(state);
  for (const role of ['research', 'safety', 'service']) {
    for (const count of [-1, 1.5, 101, 0, 100]) {
      const state = {
        lab: {
          teams: { research: 0, safety: 0, service: 0, [role]: count },
          hired: count,
          morale: 42,
        },
      };
      const result = migratePersonnel(state);
      if (count === 0 || count === 100)
        expect(result.lab.employees).toHaveLength(count);
      else expect(result).toBe(state);
    }
  }
  const old = { lab: { ...lab, rulesVersion: 1 } };
  expect(migratePersonnel(old)).toMatchObject({
    lab: {
      ...old.lab,
      rulesVersion: 2,
      incidentGrace: 2,
      introductionComplete: true,
      remoteAdministration: true,
      lastIncidentCost: 0,
    },
    toast:
      'Incident rules upgraded. Ledger preserved; two protected settlements. Original slot backed up.',
  });
});

test('employee thoughts reflect current staffing, fatigue, consent and heat', () => {
  const lab = createLab();
  lab.cooling = lab.compute;
  const person = lab.employees[0];
  person.fatigue = 39;
  expect(employeeThoughts(lab, person)).toEqual([
    'My clinical reliability work has room to breathe. Thank you for listening.',
  ]);
  person.fatigue = 40;
  lab.data = 'scraped';
  lab.cooling--;
  lab.teams.safety = 0;
  lab.teams.service = 0;
  lab.deployed = ['atlas'];
  lab.deployments = createDeployments(lab);
  expect(employeeThoughts(lab, person)).toEqual([
    'I need recovery time. Protect a shift or arrange team rest.',
    'Cooling cannot serve every rack. Ask Ion about repairs before buying more compute.',
    'Who consented to this dataset? Switch to licensed data or resolve the rights complaint.',
    'Nobody is evaluating our work. Assign someone to safety before release.',
    'Support is overloaded. Assign an operator before taking more users.',
  ]);
});

test('accepts a recruit and rejects a single inconsistent team total', () => {
  expect(parseStaffOrder('hire:kit')).toEqual({
    ok: true,
    value: { kind: 'hire', id: 'kit' },
  });
  const lab = createLab();
  lab.teams.service++;
  expect(parsePersonnel(lab)).toEqual({ ok: false, error: 'personnel' });
});

test('legacy teams prefer founders whose specialties match the job', () => {
  const state = {
    lab: {
      teams: { research: 0, safety: 1, service: 1 },
      hired: 2,
      morale: 62,
    },
  };
  expect(
    migratePersonnel(state).lab.employees.map(person => person.id)
  ).toEqual(['sable', 'ion']);
});

test('zero demand with no operators does not trigger a support warning', () => {
  const lab = createLab();
  lab.teams.service = 0;
  lab.cooling = lab.compute;
  expect(employeeThoughts(lab, lab.employees[0])).toEqual([
    'My clinical reliability work has room to breathe. Thank you for listening.',
  ]);
});

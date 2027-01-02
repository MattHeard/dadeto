import { expect, test } from '@jest/globals';
import {
  rollbackDraft,
  recordDraft,
  createPlanning,
} from '../../../../src/logic/core/browser/game/neon-covenant/planning.js';
import {
  parsePlanning,
  parseDraftCommand,
  migratePlanning,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/planning.js';
const undoPlanningOrder = state =>
  rollbackDraft(state, parsePlanning(state.lab), 'undo');
const clearPlanningOrders = state =>
  rollbackDraft(state, parsePlanning(state.lab), 'clear');

test('checks every earlier assignment against the projected roster before issuing any refund', () => {
  const first = {
    kind: 'assignment',
    employee: 'ada',
    from: 'research',
    to: 'safety',
  };
  const second = { ...first, from: 'safety', to: 'service' };
  const state = {
    lab: {
      employees: [{ id: 'ada', role: 'service' }],
      teams: { research: 0, safety: 0, service: 1 },
      cash: 40,
      decisions: 4,
      planning: { orders: [first, second] },
      programs: {},
      infrastructure: {},
    },
  };
  const original = structuredClone(state);
  expect(parsePlanning(state.lab).ok).toBe(true);
  const undone = undoPlanningOrder(state);
  expect(undone.lab.employees[0].role).toBe('safety');
  expect(undone.lab.planning.orders).toEqual([first]);
  const cleared = clearPlanningOrders(state);
  expect(cleared.lab.teams).toEqual({ research: 1, safety: 0, service: 0 });
  expect(cleared.lab.decisions).toBe(6);
  expect(cleared.lab.cash).toBe(40);
  expect(state).toEqual(original);
  first.to = 'service';
  expect(parsePlanning(state.lab).ok).toBe(false);
  for (const rollback of [undoPlanningOrder, clearPlanningOrders]) {
    const result = rollback(state);
    expect(result.lab).toBe(state.lab);
    expect(result.toast).toBe(
      'Planning history is invalid; nothing was changed.'
    );
  }
});

/**
 * Start a draft with two employees and no installed equipment.
 * @returns {object} Independent lab fixture.
 */
function freshLab() {
  return {
    focus: 'atlas',
    employees: [
      { id: 'ada', role: 'research' },
      { id: 'ion', role: 'service' },
    ],
    teams: { research: 1, service: 1, safety: 0 },
    cash: 40,
    decisions: 4,
    planning: createPlanning(),
    programs: {
      atlas: {
        settings: { size: 'standard', hosting: 'local' },
        milestones: [],
      },
    },
    evaluated: { atlas: 9, ghost: 2 },
    infrastructure: { refurbished: 0, heatRecovery: 0 },
    compute: 0,
    cooling: 0,
  };
}

test('records only a reversible decision with exactly one attention spent', () => {
  const lab = freshLab();
  for (const command of [
    'assign:ada:service:extra',
    'other:refurbished',
    'other:ada:service',
    'other:size:compact',
    'assign:missing:service',
    'assign:ada:invalid',
    'configure:size:standard',
    'configure:size:missing',
    'configure:size:compact:extra',
    'infra:missing',
    'infra:refurbished:extra',
    'contract:clinic:balanced',
    'promise:ada',
  ])
    expect(parseDraftCommand(lab, command)).toBeUndefined();
  for (const role of ['research', 'safety', 'service'])
    expect(parseDraftCommand(lab, `assign:ada:${role}`)).toEqual({
      kind: 'assignment',
      employee: 'ada',
      from: 'research',
      to: role,
    });
  const inverse = parseDraftCommand(lab, 'infra:refurbished');
  expect(inverse).toEqual({
    kind: 'infrastructure',
    id: 'refurbished',
    countBefore: 0,
  });
  for (const decisions of [2, 3, 4, 5]) {
    const applied = { lab: { ...lab, decisions, cash: 22 }, toast: 'accepted' };
    expect(recordDraft(lab, applied, undefined)).toBe(applied);
    const recorded = recordDraft(lab, applied, inverse);
    if (decisions !== 3) expect(recorded).toBe(applied);
    else
      expect(recorded).toEqual({
        ...applied,
        lab: { ...applied.lab, planning: { orders: [inverse] } },
      });
  }
  expect(lab.planning.orders).toEqual([]);
});

test('restores settings and evaluation checkpoints in reverse order', () => {
  const lab = freshLab();
  const a = parseDraftCommand(lab, 'configure:size:compact');
  expect(a).toEqual({
    kind: 'configuration',
    project: 'atlas',
    axis: 'size',
    from: 'standard',
    to: 'compact',
    previousEvaluation: 9,
  });
  lab.programs.atlas.settings.size = 'compact';
  lab.evaluated.atlas = 0;
  const b = parseDraftCommand(lab, 'configure:size:frontier');
  lab.programs.atlas.settings.size = 'frontier';
  lab.planning.orders = [a, b];
  const original = structuredClone(lab);
  const result = clearPlanningOrders({ lab });
  expect(result).toEqual({
    lab: { ...freshLab(), cash: 64, decisions: 6 },
    toast: 'Cleared 2 draft orders; their prices and attention were returned.',
  });
  expect(lab).toEqual(original);
  lab.evaluated.atlas = 7;
  expect(clearPlanningOrders({ lab }).lab.evaluated.atlas).toBe(7);
  for (const fields of [
    { extra: 1 },
    { project: 'missing' },
    { axis: 'missing' },
    { axis: ['size'] },
    { from: ['standard'] },
    { from: 'bad' },
    { to: 'standard' },
    { previousEvaluation: Infinity },
  ]) {
    lab.planning.orders = [{ ...a, ...fields }, b];
    expect(parsePlanning(lab).ok).toBe(false);
  }
});

test('requires the full equipment stack to fit available capacity before refunding', () => {
  const lab = freshLab();
  lab.compute = 4;
  lab.cooling = 3;
  lab.infrastructure = { refurbished: 2, heatRecovery: 1 };
  const order = { kind: 'infrastructure', id: 'refurbished', countBefore: 0 };
  lab.planning.orders = [
    order,
    { ...order, countBefore: 1 },
    { ...order, id: 'heatRecovery' },
  ];
  const state = { lab };
  expect(clearPlanningOrders(state)).toEqual({
    lab: { ...freshLab(), cash: 98, decisions: 6 },
    toast: 'Cleared 3 draft orders; their prices and attention were returned.',
  });
  const undo = undoPlanningOrder(state);
  expect(undo.toast).toBe(
    'Undid infrastructure order. Its price and attention were returned.'
  );
  expect(undo.lab.cash).toBe(62);
  expect(undo.lab.decisions).toBe(5);
  for (const change of [
    { compute: 3 },
    { cooling: 2 },
    { infrastructure: null },
    { employees: null },
    { programs: null },
  ])
    expect(parsePlanning({ ...lab, ...change }).ok).toBe(false);
  for (const fields of [
    { extra: 0 },
    { id: ['refurbished'] },
    { id: 'missing' },
    { countBefore: 0.5 },
    { countBefore: 1 },
  ]) {
    lab.planning.orders[0] = { ...order, ...fields };
    expect(parsePlanning(lab).ok).toBe(false);
  }
});

test('bounds draft size and upgrades only rules ten', () => {
  const lab = freshLab();
  expect(undoPlanningOrder({ lab }).toast).toBe('No draft order to undo.');
  expect(clearPlanningOrders({ lab }).toast).toBe(
    'The planning draft is empty.'
  );
  for (const raw of [
    null,
    {},
    { planning: { orders: 'bad' } },
    { planning: { orders: [], extra: true } },
    ...[null, 1, {}, { kind: 'unknown' }].map(entry => ({
      ...lab,
      planning: { orders: [entry] },
    })),
  ])
    expect(parsePlanning(raw)).toEqual({ ok: false, error: 'planning' });
  const order = parseDraftCommand(lab, 'assign:ada:research');
  lab.planning.orders = Array(6).fill(order);
  expect(parsePlanning(lab).ok).toBe(true);
  lab.planning.orders.push(order);
  expect(parsePlanning(lab).ok).toBe(false);
  const saved = { slot: 2, lab: { rulesVersion: 10, cash: 5 } };
  const upgraded = migratePlanning(saved);
  expect(upgraded).toEqual({
    slot: 2,
    lab: { rulesVersion: 11, cash: 5, planning: { orders: [] } },
    toast: 'Planning Desk unlocked. Existing campaign decisions are preserved.',
  });
  for (const state of [{}, upgraded])
    expect(migratePlanning(state)).toBe(state);
});

test('accepts empty drafts without requiring a roster', () => {
  expect(parsePlanning({ planning: { orders: [] } })).toEqual({
    ok: true,
    value: { orders: [] },
  });
});

test('restores only the assigned employee and checks both roles', () => {
  const lab = freshLab();
  const order = parseDraftCommand(lab, 'assign:ada:safety');
  lab.employees[0].role = 'safety';
  lab.teams = { research: 0, safety: 1, service: 1 };
  lab.planning.orders = [order];
  expect(undoPlanningOrder({ lab }).lab.employees).toEqual(
    freshLab().employees
  );
  for (const changes of [
    { extra: 1 },
    { from: 'bad' },
    { to: 'bad' },
    { employee: 1 },
  ]) {
    const entry = { ...order, ...changes };
    lab.employees = [{ id: entry.employee, role: entry.to }];
    lab.planning.orders = [entry];
    expect(parsePlanning(lab).ok).toBe(false);
  }
  lab.employees = [null];
  lab.planning.orders = [order];
  expect(parsePlanning(lab).ok).toBe(false);
});

test('projects settings independently for every program', () => {
  const lab = freshLab();
  const order = parseDraftCommand(lab, 'configure:size:compact');
  for (const project of ['atlas', 'ghost', 'lumen']) {
    lab.planning.orders.push({ ...order, project });
    lab.programs[project] = { settings: { size: 'compact' } };
  }
  expect(parsePlanning(lab).ok).toBe(true);
  const to = ['compact'];
  lab.planning.orders = [{ ...order, to }];
  lab.programs.atlas.settings.size = to;
  expect(parsePlanning(lab).ok).toBe(false);
  lab.planning.orders = [order];
  for (const program of [{}, undefined]) {
    lab.programs.atlas = program;
    expect(parsePlanning(lab).ok).toBe(false);
  }
});

test('rejects disguised purchases and equipment above the installation limit', () => {
  const lab = freshLab();
  lab.compute = 8;
  lab.infrastructure.refurbished = 1;
  lab.planning.orders = [{ kind: 'forged', id: 'refurbished', countBefore: 0 }];
  expect(parsePlanning(lab).ok).toBe(false);
  lab.infrastructure.refurbished = 3;
  lab.planning.orders = [
    { kind: 'infrastructure', id: 'refurbished', countBefore: 2 },
  ];
  expect(parsePlanning(lab).ok).toBe(false);
});

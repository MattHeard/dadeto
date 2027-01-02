import { expect, test } from '@jest/globals';
import {
  clearPlanningOrders,
  undoPlanningOrder,
  validPlanning,
} from '../../../../src/core/browser/game/neon-covenant/planning.js';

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
  expect(validPlanning(state.lab)).toBe(true);
  const undone = undoPlanningOrder(state);
  expect(undone.lab.employees[0].role).toBe('safety');
  expect(undone.lab.planning.orders).toEqual([first]);
  const cleared = clearPlanningOrders(state);
  expect(cleared.lab.teams).toEqual({ research: 1, safety: 0, service: 0 });
  expect(cleared.lab.decisions).toBe(6);
  expect(cleared.lab.cash).toBe(40);
  expect(state).toEqual(original);
  first.to = 'service';
  expect(validPlanning(state.lab)).toBe(false);
  for (const rollback of [undoPlanningOrder, clearPlanningOrders]) {
    const result = rollback(state);
    expect(result.lab).toBe(state.lab);
    expect(result.toast).toBe(
      'Planning history is invalid; nothing was changed.'
    );
  }
});

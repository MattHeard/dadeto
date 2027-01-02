import { expect, test } from '@jest/globals';
import {
  orientationEntries,
  orientationOrder,
  orientationRows,
  orientationStage,
} from '../../../../src/logic/core/browser/game/neon-covenant/orientation.js';

test('each lesson retains its commands, controller labels and selection marker', () => {
  const state = { world: { day: 1 }, lab: {}, menu: { selected: 0 } };
  expect(orientationStage(state)).toBe(5);
  const lessons = [];
  for (let stage = 0; stage <= 5; stage++) {
    state.lab.firstShiftGuide = stage;
    state.menu.selected = stage % 3;
    expect(orientationStage(state)).toBe(stage);
    lessons.push({
      commands: orientationEntries(state).map(row => row[1]),
      rows: orientationRows(state),
    });
  }
  expect(lessons).toMatchSnapshot();
  state.world.day = 2;
  state.lab.firstShiftGuide = 0;
  expect(orientationStage(state)).toBe(5);
});

test('real orders spend attention before advancing, declining is free and the guide caps at settlement', () => {
  for (const [command, order, stage] of [
    ['lesson:decline', null, 0],
    ['lesson:clinic', 'contract:clinic', 0],
    ['lesson:cooling', 'cooling', 4],
  ]) {
    const state = {
      world: { day: 1 },
      lab: { firstShiftGuide: stage, decisions: 3 },
    };
    const orders = [];
    const result = orientationOrder(state, command, (current, action) => {
      expect(current).toBe(state);
      orders.push(action);
      return {
        ...current,
        lab: { ...current.lab, decisions: 2 },
        receipt: action,
      };
    });
    expect(orders).toEqual(order ? [order] : []);
    expect(result).toEqual({
      world: { day: 1 },
      lab: { firstShiftGuide: stage === 4 ? 4 : 1, decisions: order ? 2 : 3 },
      ...(order ? { receipt: order } : {}),
      menu: { page: 'orientation', selected: 0 },
      toast:
        'Choices are real. X: first-shift guide. Only END SHIFT runs time.',
    });
  }
});

test('rejected orders retain the management result', () => {
  const state = {
    world: { day: 1 },
    lab: { firstShiftGuide: 1, decisions: 3 },
  };
  for (const lab of [state.lab, { ...state.lab }]) {
    const rejected = { ...state, lab, toast: 'Unavailable' };
    expect(orientationOrder(state, 'lesson:cooling', () => rejected)).toBe(
      rejected
    );
  }
});

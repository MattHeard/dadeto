import { expect, test } from '@jest/globals';
import {
  orientationEntries,
  orientationRows,
  orientationStage,
} from '../../../../src/core/browser/game/neon-covenant/orientation.js';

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

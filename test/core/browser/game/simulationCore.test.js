import { expect, test } from '@jest/globals';
import {
  createSimulationClockState,
  advanceSimulationFrame,
  copyGameInputState,
  mergeRestoredGameState,
} from '../../../../src/logic/core/browser/game/simulationCore.js';

test('a frame increments time and clamps the remaining movement cooldown', () => {
  const initial = createSimulationClockState();
  expect(initial).toEqual({
    mode: 'world',
    tick: 0,
    moveCooldown: 0,
    lastActions: [],
  });
  const state = { ...initial, tick: 7, moveCooldown: 30 };
  const frame = advanceSimulationFrame(state, 20);
  expect(frame).toEqual({ ...initial, tick: 8, moveCooldown: 10 });
  expect(advanceSimulationFrame(frame, 20).moveCooldown).toBe(0);
  expect(state.tick).toBe(7);
});
test('input snapshots isolate both sets', () => {
  const input = { held: new Set(['up']), pressed: new Set(['a']) };
  const next = copyGameInputState(input);
  expect(next).toEqual(input);
  expect(next.held).not.toBe(input.held);
  expect(next.pressed).not.toBe(input.pressed);
});
test('recomputed fields override only the matching saved fields', () => {
  expect(
    mergeRestoredGameState(
      { mode: 'pause', tick: 7 },
      { mode: 'world', lastActions: [] }
    )
  ).toEqual({ mode: 'world', tick: 7, lastActions: [] });
});

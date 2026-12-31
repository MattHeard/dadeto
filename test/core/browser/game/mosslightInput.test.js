import { expect, test } from '@jest/globals';
import {
  createInputState,
  updateInput,
  consumePressed,
  actionsFromInput,
  gamepadActions,
} from '../../../../src/logic/boundary/browser/game/mosslight-valley/input.js';

test.each([
  ['ArrowUp', 'up'],
  ['ArrowDown', 'down'],
  ['ArrowLeft', 'left'],
  ['ArrowRight', 'right'],
  ['A', 'a'],
  ['b', 'b'],
  ['X', 'x'],
  ['y', 'y'],
  ['E', 'interact'],
])('tracks %s from press through release', (key, action) => {
  const start = createInputState();
  const down = updateInput(start, { key, type: 'keydown' });
  expect(down.held).toEqual(new Set([action]));
  expect(down.pressed).toEqual(new Set([action]));
  expect(actionsFromInput(start)).toEqual([]);
  expect(actionsFromInput(down)).toEqual([action]);
  const held = consumePressed(down);
  expect(held.pressed.size).toBe(0);
  expect(actionsFromInput(held)).toEqual([action]);
  const up = updateInput(down, { key, type: 'keyup' });
  expect(up.held.size).toBe(0);
  expect(actionsFromInput(up)).toEqual([action]);
  expect(actionsFromInput(consumePressed(up))).toEqual([]);
});

test('ignores malformed and unmapped keys', () => {
  const state = createInputState();
  for (const event of [null, {}, { key: 42 }, { key: 'z' }])
    expect(updateInput(state, event)).toBe(state);
  expect(updateInput(state, { key: 'a', type: 'keypress' })).toEqual(state);
});

test('only reads the first connected controller and excludes stick thresholds', () => {
  expect(gamepadActions()).toEqual([]);
  expect(gamepadActions([null, {}, { axes: [1, 1] }])).toEqual([]);
  for (const n of [0.55, -0.55])
    expect(gamepadActions([{ axes: [n, n] }])).toEqual([]);
  expect(gamepadActions([{ axes: [-1, -1] }])).toEqual(['up', 'left']);
  expect(gamepadActions([{ axes: [1, 1] }])).toEqual(['down', 'right']);
});
test.each([
  [0, 'a'],
  [1, 'b'],
  [2, 'x'],
  [3, 'y'],
  [4, 'interact'],
  [12, 'up'],
  [13, 'down'],
  [14, 'left'],
  [15, 'right'],
])('maps controller button %i', (index, action) => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    pressed: i === index,
  }));
  expect(gamepadActions([null, { buttons }])).toEqual([action]);
});

test('accepts empty and sparse controller button lists', () => {
  expect(gamepadActions([{ buttons: [] }])).toEqual([]);
  const buttons = [];
  buttons[4] = { pressed: true };
  expect(gamepadActions([{ buttons }])).toEqual(['interact']);
});

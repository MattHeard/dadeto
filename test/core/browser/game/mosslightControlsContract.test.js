import { expect, test } from '@jest/globals';
import {
  controllerSelection,
  controllerMenu,
  menuEntries,
  menuLines,
} from '../../../../src/logic/core/browser/game/mosslight-valley/controls.js';
const state = { tick: 12, mode: 'world', quickAction: 'farm' };
const frame = {
  ...state,
  world: { flags: { memoryCount: 2 }, relationships: { mira: 4 } },
  inventory: { tea: 3, seed: 1, fruit: 2, book: 1 },
  journal: [
    { status: 'active', title: 'Help' },
    { status: 'rumor', title: 'Lost' },
  ],
};

test.each([
  'main',
  'actions',
  'assign',
  'saves',
  'reset',
  'journal',
  'inventory',
  'paused',
])('page %s lists its commands and visible rows', page => {
  const current = { ...frame, menu: { page } };
  expect(menuEntries(current)).toMatchSnapshot();
  expect(menuLines(current)).toMatchSnapshot();
});
test('battle actions, unassigned shortcuts and blank journal values', () => {
  expect(
    menuEntries({ menu: { page: 'actions' }, battle: {} })
  ).toMatchSnapshot();
  expect(menuEntries({ menu: { page: 'assign' } })).toMatchSnapshot();
  expect(
    menuLines({
      world: { flags: {}, relationships: {} },
      menu: { page: 'journal' },
    })
  ).toMatchSnapshot();
  expect(
    menuLines({ ...frame, menu: { page: 'main', selected: 7 } })
  ).toMatchSnapshot();
});
test.each([
  ['down', 3, 0],
  ['right', 2, 3],
  ['up', 0, 3],
  ['left', 2, 1],
  ['a', 1, 1],
])('wraps %s', (key, selected, next) => {
  expect(controllerSelection(selected, [key], 4)).toBe(next);
});
test('opening, backing out and closing keep suspended state', () => {
  expect(controllerMenu(state, ['a'])).toEqual({ state, handled: false });
  const main = { ...state, menu: { page: 'main', selected: 0 } };
  const assign = { ...state, menu: { page: 'assign', selected: 0 } };
  const closed = { state: { ...state, menu: null }, handled: true };
  expect(controllerMenu(state, ['x'])).toEqual({ state: main, handled: true });
  expect(controllerMenu(state, ['y'])).toEqual({
    state: assign,
    handled: true,
  });
  expect(controllerMenu(assign, ['x'])).toEqual(closed);
  expect(controllerMenu(main, ['b'])).toEqual(closed);
  expect(controllerMenu(assign, ['b'])).toEqual({ state: main, handled: true });
  expect(controllerMenu(main, ['y'])).toEqual({ state: assign, handled: true });
  for (const before of [
    { ...state, mode: 'journal' },
    { ...state, dialogue: {}, battle: {} },
  ]) {
    expect(controllerMenu(before, ['x'])).toEqual({
      handled: true,
      state: {
        ...before,
        dialogue: null,
        mode: before.battle ? 'battle' : 'world',
      },
    });
    expect(controllerMenu(before, [])).toEqual({
      state: before,
      handled: false,
    });
  }
});
test('selection wraps before commands run and preserves unrelated menu fields', () => {
  const menu = { page: 'main', hint: 'help' };
  expect(controllerMenu({ ...state, menu }, ['up'])).toEqual({
    handled: true,
    state: { ...state, menu: { ...menu, selected: 8 } },
  });
  expect(controllerMenu({ ...state, menu }, ['down', 'a'])).toEqual({
    handled: true,
    state: { ...state, menu: { page: 'assign', selected: 0 } },
  });
});
test.each([
  ['main', 3, 'journal'],
  ['actions', 1, 'farm'],
])('dispatches actions from %s', (page, selected, action) => {
  expect(controllerMenu({ ...state, menu: { page, selected } }, ['a'])).toEqual(
    { state: { ...state, menu: null }, handled: false, action }
  );
});
test('shortcut assignment strips the marker and returns to play', () => {
  for (const [selected, quickAction, label] of [
    [1, 'farm', 'Tend crop'],
    [0, 'fish', 'Fish'],
  ]) {
    expect(
      controllerMenu({ ...state, menu: { page: 'assign', selected } }, ['a'])
    ).toEqual({
      handled: true,
      state: {
        ...state,
        menu: null,
        quickAction,
        toast: `B assigned: ${label}. X: menu. Y: assign B.`,
      },
    });
  }
});
test('closing and loading use distinct commands', () => {
  expect(
    controllerMenu({ ...state, menu: { page: 'main', selected: 8 } }, ['a'])
  ).toEqual({ state: { ...state, menu: null }, handled: true });
  expect(
    controllerMenu({ ...state, menu: { page: 'saves', selected: 2 } }, ['a'])
  ).toEqual({
    state: { ...state, menu: null, controllerCommand: 'slot:1' },
    handled: true,
  });
});

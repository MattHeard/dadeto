import { expect, test } from '@jest/globals';
import {
  startBattle,
  battleAction,
} from '../../../../src/logic/core/browser/game/mosslight-valley/combat.js';

const enemy = {
  id: 'bee',
  name: 'Bee',
  power: 3,
  hp: 15,
  weakness: 'song',
  intent: ['buzz', 'sting', 'fly'],
};
const content = { creatures: [{ ...enemy, id: 'other', power: 20 }, enemy] };
const state = {
  mode: 'world',
  tick: 5,
  inventory: { hearthTea: 2, seed: 1 },
  world: { time: 9, flags: { heard: true } },
};
const initial = {
  creatureId: 'bee',
  name: 'Bee',
  hp: 15,
  maxHp: 15,
  turn: 0,
  playerHp: 18,
  status: null,
  guarding: false,
  intent: 'buzz',
};
const active = { ...state, mode: 'battle', battle: initial };

test('starts with the first intent and ignores turns without a matching creature', () => {
  expect(startBattle(state, enemy)).toEqual(active);
  expect(battleAction(state, 'sing', content)).toBe(state);
  expect(battleAction(active, 'sing', { creatures: [] })).toBe(active);
});
test.each([
  ['sing', 'song', 7],
  ['sing', 'memory', 4],
  ['remember', 'memory', 8],
  ['remember', 'song', 4],
  ['strike', 'memory', 4],
  ['guard', 'song', 0],
])('resolves %s against %s', (action, weakness, damage) => {
  const next = battleAction(active, action, {
    creatures: [{ ...enemy, weakness }],
  });
  expect(next).toEqual({
    ...active,
    battle: {
      ...initial,
      hp: 15 - damage,
      turn: 1,
      playerHp: action === 'guard' ? 18 : 15,
      status: action === 'sing' ? 'soothed' : null,
      guarding: action === 'guard',
      intent: 'sting',
    },
    toast: 'Bee: sting.',
  });
});
test('retains the status, cycles intents and keeps the player alive', () => {
  const next = battleAction(
    {
      ...active,
      battle: { ...initial, turn: 2, status: 'soothed', playerHp: 2 },
    },
    'strike',
    content
  );
  expect(next.battle).toEqual({
    ...initial,
    hp: 11,
    turn: 3,
    status: 'soothed',
    playerHp: 1,
  });
  expect(next.toast).toBe('Bee: buzz.');
});
test('tea is spent before retaliation and healing is capped', () => {
  const empty = { ...active, inventory: {} };
  expect(battleAction(empty, 'herb', content)).toEqual({
    ...empty,
    toast: 'No tea left.',
  });
  expect(battleAction(empty, 'guard', content).battle.guarding).toBe(true);
  for (const [hp, remaining] of [
    [4, 9],
    [17, 15],
  ]) {
    const next = battleAction(
      { ...active, battle: { ...initial, playerHp: hp } },
      'herb',
      content
    );
    expect(next.inventory).toEqual({ hearthTea: 1, seed: 1 });
    expect(next.battle).toEqual({
      ...initial,
      playerHp: remaining,
      turn: 1,
      intent: 'sting',
    });
  }
});
test('exact and excess damage end combat and increment both reward counters', () => {
  for (const [hp, flags, count] of [
    [7, {}, 1],
    [3, { memoryCount: 2 }, 3],
  ]) {
    const before = {
      ...active,
      world: { time: 9, flags: { heard: true, ...flags } },
      battle: { ...initial, hp },
    };
    expect(battleAction(before, 'sing', content)).toEqual({
      ...state,
      battle: null,
      inventory: { ...state.inventory, dreamFragment: 1 },
      world: {
        time: 9,
        flags: { heard: true, battleWon: true, memoryCount: count },
      },
      toast: 'Bee leaves a dream fragment.',
    });
  }
});

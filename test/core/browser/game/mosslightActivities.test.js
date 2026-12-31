import { expect, test } from '@jest/globals';
import {
  addInventoryItem,
  farmAction,
  fishAction,
  dawnActivities,
  craftItem,
} from '../../../../src/logic/core/browser/game/mosslight-valley/activities.js';

const empty = { crop: null, plantedDay: null, wateredDay: null };
const state = {
  farm: empty,
  inventory: { moonSeed: 2, tea: 3 },
  tick: 7,
  world: { time: 8, day: 4, season: 'spring', weather: 'mist', mapId: 'shore' },
};
const content = {
  crops: {
    moonTurnip: { days: 2, seasons: ['summer', 'spring'], item: 'turnip' },
  },
  fish: { lamp: { weather: ['sun', 'mist'], hours: [8, 24], item: 'lamp' } },
};
test('adds quantities to existing stacks without changing the source', () => {
  expect(addInventoryItem(state.inventory, 'tea', 4)).toEqual({
    moonSeed: 2,
    tea: 7,
  });
  expect(addInventoryItem(state.inventory, 'salt')).toEqual({
    moonSeed: 2,
    tea: 3,
    salt: 1,
  });
});
test('planting spends one seed and watering is limited to once a day', () => {
  const bare = { ...state, inventory: {} };
  expect(farmAction(bare, content)).toEqual({
    ...bare,
    toast: 'The soil is waiting for a seed.',
  });
  const planted = farmAction(state, content);
  const farm = { crop: 'moonTurnip', plantedDay: 4, wateredDay: null };
  expect(planted).toEqual({
    ...state,
    farm,
    inventory: { moonSeed: 1, tea: 3 },
    toast: 'You plant a moon seed.',
  });
  const wet = farmAction(planted, content);
  expect(wet).toEqual({
    ...planted,
    farm: { ...farm, wateredDay: 4 },
    toast: 'The soil drinks the rain you brought.',
  });
  expect(farmAction(wet, content)).toEqual({
    ...wet,
    toast: 'The seed is dreaming underground.',
  });
  expect(dawnActivities(wet)).toEqual({
    ...wet,
    farm,
    world: { ...state.world, time: 7 },
  });
});
test('only mature, dated crops in season yield an item', () => {
  const mature = {
    ...state,
    farm: { crop: 'moonTurnip', plantedDay: 2, wateredDay: 3 },
  };
  expect(farmAction(mature, content)).toEqual({
    ...state,
    inventory: { ...state.inventory, turnip: 1 },
    toast: 'A moon turnip glows in your hands.',
  });
  for (const before of [
    { ...mature, farm: { ...mature.farm, plantedDay: null } },
    { ...mature, world: { ...state.world, season: 'winter' } },
  ]) {
    expect(farmAction(before, content).farm.wateredDay).toBe(4);
  }
});
test('fishing uses the shore, weather, inclusive start and exclusive end', () => {
  const inland = { ...state, world: { ...state.world, mapId: 'town' } };
  expect(fishAction(inland, content)).toEqual({
    ...inland,
    toast: 'The fishing line needs water.',
  });
  for (const change of [{ time: 7 }, { time: 24 }, { weather: 'rain' }]) {
    const before = { ...state, world: { ...state.world, ...change } };
    expect(fishAction(before, content)).toEqual({
      ...before,
      toast: 'Only your reflection bites.',
    });
  }
  for (const time of [8, 23.75]) {
    expect(
      fishAction({ ...state, world: { ...state.world, time } }, content)
    ).toEqual({
      ...state,
      world: { ...state.world, time: time === 8 ? 8.25 : 0 },
      inventory: { ...state.inventory, lamp: 1 },
      toast: 'A lantern fish hums softly in the bucket.',
    });
  }
});
test('crafting requires every ingredient and deducts exact quantities', () => {
  const recipe = {
    ingredients: [
      ['moonSeed', 2],
      ['tea', 1],
    ],
    output: 'tea_for_two',
  };
  expect(craftItem(state, recipe)).toEqual({
    ...state,
    inventory: { moonSeed: 0, tea: 2, [recipe.output]: 1 },
    toast: 'Made tea for two.',
  });
  for (const inventory of [
    { tea: 3 },
    { moonSeed: 2, tea: 0 },
    { moonSeed: 1, tea: 3 },
  ]) {
    const before = { ...state, inventory };
    expect(craftItem(before, recipe)).toEqual({
      ...before,
      toast: 'You are missing something.',
    });
  }
  expect(state.inventory).toEqual({ moonSeed: 2, tea: 3 });
});

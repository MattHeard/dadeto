import { beforeEach, expect, test } from '@jest/globals';
import {
  createWorld,
  advanceClock,
  cameraFor,
  movePlayer,
  isBlocked,
  findExit,
  findWorldEntry,
} from '../../../../src/logic/core/browser/game/mosslight-valley/world.js';

const start = { map: 'town', x: 2, y: 3, facing: 'up' };
const town = { width: 21, height: 17, blocked: ['6,5', '3,3'], exits: [] };
const farm = { width: 4, height: 3, blocked: [], exits: [] };
const content = {
  maps: { town, farm },
  start,
  npcs: [{ id: 'iris' }, { id: 'bee' }],
};
let world;
beforeEach(() => {
  world = createWorld(content);
});

test('starts with an independent player and a neutral relationship for every actor', () => {
  expect(createWorld(content)).toEqual({
    player: start,
    mapId: 'town',
    location: 'town',
    map: town,
    day: 1,
    time: 8,
    season: 'spring',
    weather: 'mist',
    relationships: { iris: 0, bee: 0 },
    flags: {},
    transition: 0,
  });
  expect(world.player).not.toBe(start);
  expect(findWorldEntry([0, 1], () => true)).toBe(0);
  expect(findWorldEntry([], () => true)).toBeNull();
});

test.each([
  [0, 0, false],
  [20, 16, false],
  [-1, 2, true],
  [1, -1, true],
  [21, 0, true],
  [0, 17, true],
  [3, 3, true],
  [3, 4, false],
  [4, 3, false],
])('checks tile %i,%i', (x, y, blocked) => {
  expect(isBlocked(town, x, y)).toBe(blocked);
});
test('objects occupy only their exact coordinates', () => {
  const map = {
    ...town,
    objects: [
      { x: 7, y: 8 },
      { x: 1, y: 2 },
    ],
  };
  expect(isBlocked(map, 1, 2)).toBe(true);
  expect(isBlocked(map, 1, 1)).toBe(false);
  expect(isBlocked(map, 2, 2)).toBe(false);
});
test.each([
  ['up', 2, 2],
  ['down', 2, 4],
  ['left', 1, 3],
  ['right', 2, 3],
])('faces %s even when blocked', (direction, x, y) => {
  const next = movePlayer(world, direction, content);
  expect(next).toEqual({
    ...world,
    player: { ...start, x, y, facing: direction },
  });
});
test('only actors on the destination tile of this map stop movement', () => {
  const npc = { map: 'town', x: 2, y: 4 };
  const before = { ...world, transition: 7, npcs: [{ ...npc, x: 7 }, npc] };
  expect(movePlayer(before, 'down', content)).toEqual({
    ...before,
    player: { ...start, facing: 'down' },
  });
  for (const change of [{ map: 'farm' }, { x: 1 }, { y: 5 }]) {
    const next = movePlayer(
      { ...before, npcs: [{ ...npc, ...change }] },
      'down',
      content
    );
    expect(next.player.y).toBe(4);
    expect(next.transition).toBe(0);
  }
  expect(movePlayer(before, 'wait', content)).toBe(before);
});
test('checks gated destinations before falling back to an edge exit', () => {
  const exit = { x: 2, y: 2, map: 'farm', to: [1, 0], requires: 'pass' };
  const map = { ...town, exits: [exit] };
  expect(findExit(map, 2, 2, {})).toBeNull();
  expect(findExit(map, 2, 3, { pass: true })).toBeNull();
  expect(findExit(map, 1, 2, { pass: true })).toBeNull();
  const before = { ...world, map, flags: { pass: true } };
  expect(movePlayer(before, 'up', content)).toEqual({
    ...before,
    map: farm,
    mapId: 'farm',
    location: 'farm',
    player: { ...start, x: 1, y: 0 },
    transition: 8,
  });
  const edge = {
    ...world,
    map: { ...town, exits: [{ x: 0, y: 3, map: 'farm', to: [0, 1] }] },
    player: { ...start, x: 0 },
  };
  expect(movePlayer(edge, 'left', content).mapId).toBe('farm');
  expect(movePlayer(edge, 'right', content).mapId).toBe('town');
});
test('the clock rolls at midnight and cycles through all seasons', () => {
  expect(advanceClock(world)).toEqual({
    ...world,
    time: 8 + 10 / 60,
    weather: 'dream',
  });
  expect(advanceClock({ ...world, time: 23.5 }, 30)).toEqual({
    ...world,
    time: 0,
    day: 2,
    weather: 'sun',
  });
  for (const [days, season] of [
    [7, 'spring'],
    [8, 'summer'],
    [16, 'autumn'],
    [24, 'winter'],
    [32, 'spring'],
  ]) {
    expect(advanceClock(world, days * 1440).season).toBe(season);
  }
  expect([0, 1, 2, 3, 4].map(n => advanceClock(world, n * 60).weather)).toEqual(
    ['dream', 'mist', 'sun', 'breeze', 'rain']
  );
});
test('centers a camera and clamps both edges even for tiny maps', () => {
  expect(cameraFor(world)).toEqual({ x: 0, y: 0 });
  const center = { ...world, player: { x: 10, y: 8 } };
  expect(cameraFor(center)).toEqual({ x: 4, y: 3 });
  expect(cameraFor(center, 7, 5)).toEqual({ x: 7, y: 6 });
  expect(cameraFor({ ...world, player: { x: 20, y: 16 } })).toEqual({
    x: 8,
    y: 7,
  });
  expect(cameraFor({ ...world, map: farm })).toEqual({ x: 0, y: 0 });
});

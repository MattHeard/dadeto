import { expect, test } from '@jest/globals';
import {
  actorAt,
  targetInFront,
  scheduleActors,
  animateActor,
} from '../../../../src/logic/core/browser/game/mosslight-valley/actors.js';
const actor = { id: 'bee', map: 'town', x: 3, y: 2 };
const world = {
  mapId: 'town',
  map: { width: 10, height: 10 },
  player: { x: 3, y: 3, facing: 'up' },
  flags: {},
  time: 8,
};
test('only matches actors at the current map and tile', () => {
  expect(actorAt(world, 3, 2)).toBeNull();
  const npcs = [
    { ...actor, map: 'farm' },
    { ...actor, x: 4 },
    { ...actor, y: 1 },
    actor,
  ];
  expect(actorAt({ ...world, npcs }, 3, 2)).toBe(actor);
  expect(actorAt({ ...world, npcs }, 0, 0)).toBeNull();
  expect(targetInFront({ world })).toEqual({ actor: null, object: null });
});
test.each([
  ['up', 3, 2],
  ['down', 3, 4],
  ['left', 2, 3],
  ['right', 4, 3],
  ['still', 3, 3],
])('faces %s', (facing, x, y) => {
  const npc = { ...actor, x, y };
  const item = { id: 'gate', x, y };
  const map = {
    ...world.map,
    objects: [{ x: x + 1, y }, { x, y: y + 1 }, item],
  };
  expect(
    targetInFront({
      world: {
        ...world,
        map,
        npcs: [npc],
        player: { ...world.player, facing },
      },
    })
  ).toEqual({ actor: npc, object: item });
});
test('uses the first unlocked schedule and falls back by period', () => {
  const npc = {
    ...actor,
    schedule: {
      morning: ['hill', 1, 2],
      afternoon: ['lake', 4, 5],
      evening: ['home', 6, 7],
    },
    scheduleAfter: {
      locked: { morning: ['barn', 8, 9] },
      met: { morning: ['road', 0, 1] },
      last: { morning: ['bridge', 2, 3] },
    },
  };
  for (const [time, map, x, y] of [
    [10, 'hill', 1, 2],
    [11, 'lake', 4, 5],
    [17, 'home', 6, 7],
  ]) {
    expect(scheduleActors([npc], { ...world, time })).toEqual([
      { ...npc, map, x, y },
    ]);
  }
  const flags = { met: true, last: true };
  expect(scheduleActors([npc], { ...world, flags })[0].map).toBe('road');
  expect(scheduleActors([npc], { ...world, flags, time: 11 })[0].map).toBe(
    'lake'
  );
  expect(scheduleActors([actor], world)[0]).toBe(actor);
});
test('sprite frames alternate every eight ticks', () => {
  for (const [tick, frame] of [
    [7, 0],
    [8, 1],
    [16, 0],
  ])
    expect(animateActor(actor, tick)).toEqual({ ...actor, frame });
});

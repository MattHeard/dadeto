import { test, expect } from '@jest/globals';
import { spriteShapes } from '../../../../src/logic/core/browser/game/mosslight-valley/sprites.js';
import { pixelGrid } from './pixelGrid.js';

const camera = { x: 2, y: 3 };
const pixels = actor => spriteShapes({ ...camera, ...actor }, camera, 0);
test.each([
  'player',
  'mira',
  'resident',
  'uncle-vale',
  'juniper',
  'pip',
  'moth',
])('actor %s', id => {
  expect(pixelGrid(pixels({ id }))).toMatchSnapshot();
});
test.each(['well', 'farm', 'fishing', 'noticeboard', 'rest', 'memory'])(
  'prop %s',
  kind => {
    expect(pixelGrid(pixels({ kind }))).toMatchSnapshot();
  }
);
test('unknown actors and props use the player and memory artwork', () => {
  expect(pixels({ id: 'missing' })).toEqual(pixels({ id: 'player' }));
  expect(pixels({ kind: 'unknown' })).toEqual(pixels({ kind: 'memory' }));
});
test('custom art mirrors around the tile and only actor feet move', () => {
  const actor = {
    x: 4,
    y: 6,
    facing: 'left',
    art: ['.h', ...Array(9).fill('.'), 'c'],
    colours: ['red', 'blue'],
  };
  const rect = { type: 'rect', width: 1, height: 1 };
  for (const [tick, sway] of [
    [7, 0],
    [8, 1],
    [16, 0],
  ]) {
    expect(spriteShapes(actor, camera, tick)).toEqual([
      { ...rect, x: 34, y: 36, fill: 'red' },
      { ...rect, x: 35, y: 46 - sway, fill: 'blue' },
    ]);
  }
  expect(spriteShapes({ ...actor, kind: 'prop' }, camera, 8)[1].y).toBe(46);
});
test.each([
  [-1, 0, 0],
  [0, -1, 0],
  [0, 0, 1],
  [159, 107, 1],
  [160, 107, 0],
  [159, 108, 0],
])('clips pixel at %i,%i', (x, y, count) => {
  expect(
    spriteShapes({ x: x / 12, y: y / 12, art: ['k'] }, { x: 0, y: 0 }, 0)
  ).toHaveLength(count);
});

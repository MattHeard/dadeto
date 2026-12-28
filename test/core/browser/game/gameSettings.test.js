import { expect, it } from '@jest/globals';
import { CONTROLLER_ACTIONS } from '../../../../src/logic/core/browser/game/controllerActions.js';
import { COMMONS_GAME_VERSION } from '../../../../src/logic/core/browser/game/the-commons-of-tomorrow/version.js';

it('keeps the handheld button order fixed across games', () => {
  expect(CONTROLLER_ACTIONS).toEqual([
    'up',
    'down',
    'left',
    'right',
    'a',
    'b',
    'x',
    'y',
  ]);
  expect(Object.isFrozen(CONTROLLER_ACTIONS)).toBe(true);
});

it('identifies the current Commons release', () => {
  expect(COMMONS_GAME_VERSION).toBe(5);
});

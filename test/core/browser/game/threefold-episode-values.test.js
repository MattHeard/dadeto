import { expect, test } from '@jest/globals';
import {
  PASSENGER_OUTCOMES,
  FERRY_OUTCOMES,
  LATCHFOLK_OUTCOMES,
  EPISODE_CLOSURES,
} from '../../../../src/logic/core/browser/game/threefold/episode-values.js';

test('save and witness vocabularies retain every episode outcome', () => {
  expect([...PASSENGER_OUTCOMES]).toEqual([
    'aboard',
    'partial',
    'evacuated',
    'lost',
  ]);
  expect([...FERRY_OUTCOMES]).toEqual(['afloat', 'lost']);
  expect([...LATCHFOLK_OUTCOMES]).toEqual([
    'unwarned',
    'warned',
    'safe',
    'lost',
  ]);
  expect([...EPISODE_CLOSURES]).toEqual(['reported', 'departed']);
});

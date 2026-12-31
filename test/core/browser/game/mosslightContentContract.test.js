import { expect, test } from '@jest/globals';
import { CONTENT } from '../../../../src/logic/core/browser/game/mosslight-valley/content.js';

test('preserves the authored chapter, schedules, map geometry and dialogue', () => {
  expect(Object.isFrozen(CONTENT)).toBe(true);
  expect(CONTENT).toMatchSnapshot();
});

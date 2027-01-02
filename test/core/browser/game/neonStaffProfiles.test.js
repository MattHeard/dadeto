import { expect, test } from '@jest/globals';
import { PERSONNEL } from '../../../../src/core/browser/game/neon-covenant/personnel.js';

test('staff console preserves the candidate order, specialties, roles and wages', () => {
  expect(Object.entries(PERSONNEL)).toMatchSnapshot();
});

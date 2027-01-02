import { expect, test } from '@jest/globals';
import { PERSONNEL } from '../../../../src/logic/core/browser/game/neon-covenant/staffProfiles.js';

test('staff console preserves the candidate order, specialties, roles and wages', () => {
  expect(Object.entries(PERSONNEL)).toMatchSnapshot();
});

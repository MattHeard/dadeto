import { expect, it } from '@jest/globals';
import { parseDatabaseId } from '../../src/logic/boundary/cloud/database-id.js';

it.each([
  [{}, undefined],
  [{ DATABASE_ID: null, DENDRITE_ENVIRONMENT: 'backup' }, 'backup'],
  [{ DATABASE_ID: 'primary', DENDRITE_ENVIRONMENT: 'backup' }, 'primary'],
  [{ DATABASE_ID: '  named  ' }, '  named  '],
  [{ DATABASE_ID: '(default)', DENDRITE_ENVIRONMENT: 'backup' }, undefined],
  [{ DATABASE_ID: '', DENDRITE_ENVIRONMENT: 'backup' }, undefined],
  [{ DATABASE_ID: '  ' }, undefined],
  [{ DATABASE_ID: 1, DENDRITE_ENVIRONMENT: 'backup' }, undefined],
])('selects the Firestore database for %j', (environment, expected) => {
  expect(parseDatabaseId(environment)).toBe(expected);
});

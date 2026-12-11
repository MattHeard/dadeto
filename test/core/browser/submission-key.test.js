import { createSubmissionKey } from '../../../src/core/browser/submission-key.js';
import { createSubmissionAttempt } from '../../../src/core/cloud/billing/submission-attempt.js';

test('browser retry keys pass the funded submission validator', () => {
  const key = createSubmissionKey();
  expect(key).toMatch(
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
  );
  expect(createSubmissionKey()).not.toBe(key);
  const identity = value => value;
  const deps = { hashUsageRequest: identity, randomUUID: createSubmissionKey };
  expect(
    createSubmissionAttempt(deps, key, {}, ['start-story', null])?.id
  ).toBe(JSON.stringify(['start-story', null, key]));
});

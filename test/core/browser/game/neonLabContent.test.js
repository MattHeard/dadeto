import { expect, test } from '@jest/globals';
import { EVALUATION_CASES } from '../../../../src/logic/core/browser/game/neon-covenant/evaluationContent.js';
import {
  DEPLOYMENT_PROFILES,
  OPERATING_RULES,
} from '../../../../src/logic/core/browser/game/neon-covenant/operationsContent.js';
import {
  RELATIONSHIP_CONTENT,
  RELATIONSHIP_RULES,
} from '../../../../src/logic/core/browser/game/neon-covenant/relationshipContent.js';

test('preserves evaluation scenarios, dependencies and findings', () => {
  expect(EVALUATION_CASES).toMatchSnapshot();
});

test('preserves deployment costs and service requirements', () => {
  expect({ DEPLOYMENT_PROFILES, OPERATING_RULES }).toMatchSnapshot();
});

test('preserves commitments, dialogue and relationship costs', () => {
  expect({ RELATIONSHIP_CONTENT, RELATIONSHIP_RULES }).toMatchSnapshot();
});

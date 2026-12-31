import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/logic/{core,boundary}/local/notion-codex/*.js'],
  ignorePatterns: [
    '**',
    '!src/logic/boundary/local/values.js',
    '!src/logic/boundary/nullableObject.js',
    '!src/logic/{core,boundary}/local/notion-codex/*.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/local/notionReplyLogic.test.js',
    '!test/core/local/notionCodex.backoff.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/local/notionReplyLogic.test.js',
        '<rootDir>/test/core/local/notionCodex.backoff.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/notion-reply.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-notion-reply-stryker'),
};

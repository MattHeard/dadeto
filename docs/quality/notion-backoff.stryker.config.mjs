import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/logic/{boundary,core}/local/notion-codex/backoff.js'],
  ignorePatterns: [
    '**',
    '!src/logic/boundary/local/values.js',
    '!src/logic/boundary/nullableObject.js',
    '!src/logic/{boundary,core}/local/notion-codex/backoff.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/core/local/notionCodex.backoff.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/core/local/notionCodex.backoff.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/notion-backoff.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-notion-backoff-stryker'),
};

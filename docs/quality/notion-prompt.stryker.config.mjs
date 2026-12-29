import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/logic/{core,boundary}/local/notion-prompt.js'],
  ignorePatterns: [
    '**',
    '!test/fixtures/typed-logic/notion-prompt.txt',
    '!src/logic/{core,boundary}/local/notion-prompt.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/core/local/notion-codex/prompt.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/core/local/notion-codex/prompt.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/notion-prompt.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-notion-prompt-stryker'),
};

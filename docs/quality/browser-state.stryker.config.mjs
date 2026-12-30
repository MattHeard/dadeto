import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/core/browser/storageLens.js',
    'src/logic/core/browser/memoryStorageLens.js',
    'src/logic/core/browser/toyLayout.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!src/core/**',
    '!src/browser/**',
    '!test/browser/storageLens.test.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/browser/memoryStorageLens.test.js',
    '!test/core/browser/toyLayout.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/browser/storageLens.test.js',
        '<rootDir>/test/browser/memoryStorageLens.test.js',
        '<rootDir>/test/core/browser/toyLayout.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/browser-state.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-browser-state-stryker'),
};

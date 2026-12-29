import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/local/interpretability/atlas-bundle-files.js',
    'src/local/interpretability/atlas-bundle-lock.js',
    'src/logic/core/local/atlas-storage.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/core/local/atlas-storage.js',
    '!src/local/interpretability/atlas-bundle-*.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/local/atlas-storage.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/local/atlas-storage.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/atlas-storage.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-atlas-storage-stryker'),
};

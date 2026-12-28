import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/core/object-minute-rental-search/search-config.js',
    'src/logic/core/object-minute-rental-search/timing.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/core/object-minute-rental-search/*.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/core/rentalSettings.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/core/rentalSettings.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/rental-settings.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-rental-settings-stryker'),
};

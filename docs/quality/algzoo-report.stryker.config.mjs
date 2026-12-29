import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/boundary/local/algzoo-report.js',
    'src/logic/core/local/algzoo-report.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/core/local/algzoo-report.js',
    '!src/logic/boundary/local/algzoo-report.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/local/algzoo-report.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/local/algzoo-report.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/algzoo-report.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-algzoo-report-stryker'),
};

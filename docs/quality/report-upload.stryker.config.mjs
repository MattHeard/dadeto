import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/local/report-upload.js',
    'src/logic/boundary/local/report-upload.js',
    'src/logic/core/local/report-upload.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/core/local/report-upload.js',
    '!src/logic/boundary/local/report-upload.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!src/local/report-upload.js',
    '!test/core/local/playwright-artifacts.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/core/local/playwright-artifacts.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/report-upload.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-report-upload-stryker'),
};

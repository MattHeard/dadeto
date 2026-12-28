import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/logic/boundary/cloud/database-id.js'],
  ignorePatterns: [
    '**',
    '!src/logic/boundary/cloud/database-id.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/cloud/database-id.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/cloud/database-id.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/database-id.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-database-id-stryker'),
};

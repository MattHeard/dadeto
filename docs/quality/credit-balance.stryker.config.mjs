import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/cloud/get-api-key-credit-v2/credit-reader.js',
    'src/logic/boundary/cloud/credit-balance.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!src/core/**',
    '!src/cloud/get-api-key-credit-v2/credit-reader.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/cloud/credit-balance.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/cloud/credit-balance.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/credit-balance.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-credit-balance-stryker'),
};

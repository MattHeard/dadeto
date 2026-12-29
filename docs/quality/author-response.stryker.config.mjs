import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/core/cloud/author-response.js',
    'src/logic/boundary/cloud/idempotency-key.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/core/cloud/author-response.js',
    '!src/logic/boundary/cloud/idempotency-key.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/cloud/author-response.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/cloud/author-response.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/author-response.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-author-response-stryker'),
};

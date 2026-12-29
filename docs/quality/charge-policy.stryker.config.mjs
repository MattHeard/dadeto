import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/logic/core/cloud/billing/dendrite-charge-policy.js'],
  ignorePatterns: [
    '**',
    '!src/logic/core/cloud/billing/dendrite-charge-policy.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/core/cloud/billing/dendrite-charge-policy.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/cloud/billing/dendrite-charge-policy.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/charge-policy.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-charge-policy-stryker'),
};

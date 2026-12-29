import base from '../../stryker.config.mjs';
import os from 'node:os';
import path from 'node:path';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/logic/core/build/cloud-utilities.js'],
  ignorePatterns: [
    '**',
    '!src/core/**',
    '!src/build/adapters/copy-cloud.js',
    '!src/logic/core/**',
    '!src/logic/boundary/**',
    '!test/fixtures/typed-logic/**',
    '!test/core/copyCloud.test.js',
    '!test/core/cloudCopyEffects.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/copyCloud.test.js',
        '<rootDir>/test/core/cloudCopyEffects.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/cloud-utilities.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-cloud-utilities-stryker'),
};

import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/cloud/cors-config.js',
    'src/logic/core/cloud/production-origins.js',
    'src/logic/boundary/cloud/cors-config.js',
  ],
  ignorePatterns: [
    '**',
    '!src/cloud/cors-config.js',
    '!src/logic/core/cloud/production-origins.js',
    '!src/logic/boundary/cloud/cors-config.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/cloud/cors-config.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/cloud/cors-config.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/cors-config.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-cors-config-stryker'),
};

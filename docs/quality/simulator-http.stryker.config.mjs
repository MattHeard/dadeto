import base from '../../stryker.config.mjs';
import os from 'node:os';
import path from 'node:path';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/local/gcp-simulator/http-response-effects.js'],
  ignorePatterns: [
    '**',
    '!src/core/**',
    '!src/logic/core/**',
    '!src/logic/boundary/**',
    '!src/local/gcp-simulator/http-response-effects.js',
    '!vendor/deepmerge/**',
    '!test/core/local/gcp-simulator/http-response-effects.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/local/gcp-simulator/http-response-effects.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/simulator-http.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-simulator-http-stryker'),
};

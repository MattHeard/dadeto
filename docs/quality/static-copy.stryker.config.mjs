import base from '../../stryker.config.mjs';
import os from 'node:os';
import path from 'node:path';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/logic/core/build/blog.js'],
  ignorePatterns: [
    '**',
    '!src/core/**',
    '!src/build/adapters/static-copy.js',
    '!src/logic/core/**',
    '!src/logic/boundary/**',
    '!test/core/copy.test.js',
    '!test/core/build-copy-path-injection.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/copy.test.js',
        '<rootDir>/test/core/build-copy-path-injection.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/static-copy.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-static-copy-stryker'),
};

import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

const tests = [
  'test/core/process-utils.test.js',
  'test/core/commonCore*.test.js',
];

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/core/build/process-utils.js',
    'src/logic/boundary/build/process-inputs.js',
  ],
  ignorePatterns: [
    '**',
    '!src/core/**',
    '!src/logic/core/**',
    '!src/logic/boundary/**',
    '!vendor/deepmerge/**',
    ...tests.map(file => `!${file}`),
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: { testMatch: tests.map(file => `<rootDir>/${file}`) },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/process-lifecycle.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-process-lifecycle-stryker'),
};

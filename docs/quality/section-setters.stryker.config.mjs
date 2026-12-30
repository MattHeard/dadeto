import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/browser/section-setters.js',
    'src/logic/core/browser/section-data.js',
    'src/logic/boundary/browser/section-input.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!src/core/**',
    '!src/browser/section-setters.js',
    '!test/core/browser/createSectionSetter.mutation.test.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/browser/setOutput.forwarding.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/browser/createSectionSetter.mutation.test.js',
        '<rootDir>/test/browser/setOutput.forwarding.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/section-setters.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-section-setters-stryker'),
};

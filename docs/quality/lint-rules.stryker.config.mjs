import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/lint/*.js', 'src/logic/{core,boundary}/lint/*.js'],
  ignorePatterns: [
    '**',
    '!src/lint/**',
    '!src/logic/core/lint/**',
    '!src/logic/boundary/lint/**',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/core/lint/**',
    '!test/core/allowEffectsRule.test.js',
    '!eslint.config.js',
    '!types/allow-effects.d.ts',
    '!src/cloud/allow-effects.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/allowEffectsRule.test.js',
        '<rootDir>/test/core/lint/*.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/lint-rules.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-lint-rules-stryker'),
};

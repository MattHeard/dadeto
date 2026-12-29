import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/core/local/ralph-launcher.js',
    'src/logic/core/local/launcher.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/core/local/launcher.js',
    '!src/logic/core/local/ralph-launcher.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/local/launcherPolicy.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/local/launcherPolicy.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/launcher-policy.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-launcher-policy-stryker'),
};

import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/boundary/local/atlas-journey.js',
    'src/logic/core/local/atlas-journey.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/core/local/atlas-journey.js',
    '!src/logic/boundary/local/atlas-journey.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/local/atlas-journey.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/local/atlas-journey.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/atlas-journey.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-atlas-journey-stryker'),
};

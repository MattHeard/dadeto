import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/local/algZooReplay.js',
    'src/logic/boundary/interpretability/algZooReplay.js',
    'src/logic/core/interpretability/algZooReplay.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/core/interpretability/algZooReplay.js',
    '!src/logic/boundary/interpretability/algZooReplay.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!src/local/algZooReplay.js',
    '!test/fixtures/interpretability/alg-zoo-m16-10.json',
    '!test/core/interpretability/algZooReplay.test.js',
    '!test/local/algZooReplay.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/local/algZooReplay.test.js',
        '<rootDir>/test/core/interpretability/algZooReplay.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/algzoo-replay.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-algzoo-replay-stryker'),
};

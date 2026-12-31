import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/boundary/browser/game/chronoflow/cellReadout.js',
    'src/logic/boundary/browser/game/chronoflow/flowVisual.js',
    'src/logic/core/browser/game/neon-covenant/recordFromKeys.js',
    'src/logic/core/browser/game/threefold/episode-values.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!src/core/browser/game/chronoflow/chronoflow.js',
    '!test/core/browser/game/recordFromKeys.test.js',
    '!test/core/browser/game/threefold-episode-values.test.js',
    '!test/core/browser/game/chronoflow-cell-readout.test.js',
    '!test/core/browser/game/chronoflow-flow-visual.test.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/browser/game/recordFromKeys.test.js',
        '<rootDir>/test/core/browser/game/threefold-episode-values.test.js',
        '<rootDir>/test/core/browser/game/chronoflow-cell-readout.test.js',
        '<rootDir>/test/core/browser/game/chronoflow-flow-visual.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/game-state.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-game-state-stryker'),
};

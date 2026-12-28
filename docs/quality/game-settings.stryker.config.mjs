import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/core/browser/game/controllerActions.js',
    'src/logic/core/browser/game/the-commons-of-tomorrow/version.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/core/browser/game/**/*.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/core/browser/game/gameSettings.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/core/browser/game/gameSettings.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/game-settings.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-game-settings-stryker'),
};

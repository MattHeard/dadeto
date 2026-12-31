import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/logic/core/browser/game/mosslight-valley/content.js'],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!test/core/browser/game/mosslightContentContract.test.js',
    '!test/core/browser/game/__snapshots__/mosslightContentContract.test.js.snap',

    '!src/logic/core/local/logic-source-paths.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/browser/game/mosslightContentContract.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/mosslightContentContract.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(
    os.tmpdir(),
    'dadeto-mosslightContentContract-stryker'
  ),
};

import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/core/browser/game/neon-covenant/orientation.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!test/core/browser/game/__snapshots__/neonGuideLedger.test.js.snap',
    '!test/core/browser/game/neonGuideLedger.test.js',

    '!src/logic/core/local/logic-source-paths.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/core/browser/game/neonGuideLedger.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/neonGuideLedger.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-neonGuideLedger-stryker'),
};

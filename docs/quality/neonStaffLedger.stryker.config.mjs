import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/core/browser/game/neon-covenant/personnel.js',
    'src/logic/boundary/browser/game/neon-covenant/personnel.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!src/core/**',
    '!test/core/browser/game/__snapshots__/neonStaffLedger.test.js.snap',
    '!test/core/browser/game/neonStaffLedger.test.js',

    '!src/logic/core/local/logic-source-paths.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/core/browser/game/neonStaffLedger.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/neonStaffLedger.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-neonStaffLedger-stryker'),
};

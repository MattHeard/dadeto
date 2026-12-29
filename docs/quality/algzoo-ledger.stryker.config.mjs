import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/local/interpretability/ledger-files.js',
    'src/local/interpretability/create-audit-ledger.js',
    'src/logic/boundary/local/algzoo-ledger.js',
    'src/logic/core/local/algzoo-ledger.js',
  ],
  ignorePatterns: [
    '**',
    '!src/local/interpretability/ledger-files.js',
    '!src/logic/core/local/algzoo-audit.js',
    '!src/logic/boundary/local/algzoo-audit.js',
    '!src/local/interpretability/create-audit-ledger.js',
    '!src/logic/core/local/algzoo-ledger.js',
    '!src/logic/boundary/local/algzoo-ledger.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/local/interpretability/algZooAuditLedger.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/local/interpretability/algZooAuditLedger.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/algzoo-ledger.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-algzoo-ledger-stryker'),
};

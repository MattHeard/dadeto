import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/local/interpretability/algZooAuditLedgerStatus.js',
    'src/logic/boundary/local/algzoo-audit.js',
    'src/logic/core/local/algzoo-audit.js',
  ],
  ignorePatterns: [
    '**',
    '!src/local/interpretability/algZooAuditLedgerStatus.js',
    '!src/logic/core/local/algzoo-audit.js',
    '!src/logic/boundary/local/algzoo-audit.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/core/local/interpretability/algZooAuditLedgerStatus.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/local/interpretability/algZooAuditLedgerStatus.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/algzoo-audit.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-algzoo-audit-stryker'),
};

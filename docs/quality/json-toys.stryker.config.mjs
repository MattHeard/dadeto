import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/boundary/browser/toys/2025-05-15/stringToJsonArray.js',
    'src/logic/boundary/browser/toys/2026-07-04/jsonCanonicalizer.js',
    'src/logic/boundary/browser/toys/2026-07-04/jsonParseErrorExplainer.js',
    'src/logic/core/browser/toys/2026-05-28/memoryResult.js',
    'src/logic/core/browser/toys/2026-07-30/ledgerBalance.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!test/toys/2025-05-15/stringToJsonArray.test.js',
    '!test/toys/2026-07-04/jsonCanonicalizer.test.js',
    '!test/toys/2026-07-04/jsonParseErrorExplainer.test.js',
    '!test/toys/2026-05-28/memoryResult.test.js',
    '!test/toys/2026-07-30/ledgerBalance.test.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/toys/2025-05-15/stringToJsonArray.test.js',
        '<rootDir>/test/toys/2026-07-04/jsonCanonicalizer.test.js',
        '<rootDir>/test/toys/2026-07-04/jsonParseErrorExplainer.test.js',
        '<rootDir>/test/toys/2026-05-28/memoryResult.test.js',
        '<rootDir>/test/toys/2026-07-30/ledgerBalance.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/json-toys.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-json-toys-stryker'),
};

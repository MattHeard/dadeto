import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/boundary/browser/toys/2025-03-21/booleanCoercer.js',
    'src/logic/boundary/browser/toys/2025-04-16/colorPalette.js',
    'src/logic/boundary/browser/toys/environment.js',
    'src/logic/core/browser/toys/2025-04-05/httpRequest.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!test/toys/2025-03-21/booleanCoercer.test.js',
    '!test/toys/2025-04-16/colorPalette.test.js',
    '!test/toys/2025-03-28/rand.test.js',
    '!test/toys/2025-06-09/uuid.test.js',
    '!test/toys/2025-05-13/base64Encoder.test.js',
    '!test/toys/2025-04-05/httpRequest.test.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/toys/2025-03-21/booleanCoercer.test.js',
        '<rootDir>/test/toys/2025-04-16/colorPalette.test.js',
        '<rootDir>/test/toys/2025-03-28/rand.test.js',
        '<rootDir>/test/toys/2025-06-09/uuid.test.js',
        '<rootDir>/test/toys/2025-05-13/base64Encoder.test.js',
        '<rootDir>/test/toys/2025-04-05/httpRequest.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/toy-helpers.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-toy-helpers-stryker'),
};

import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/cloud/submit-new-page/startup.js'],
  ignorePatterns: [
    '**',
    '!src/cloud/submit-new-page/**',
    '!src/cloud/cors-config.js',
    '!src/cloud/allow-effects.js',
    '!src/cloud/submit-new-story/shadow.js',
    '!src/core/cloud/submit-new-page/submit-new-page-core.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/mocks/**',
    '!test/cloud-functions/submitNewPage.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/cloud-functions/submitNewPage.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/page-startup.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-page-startup-stryker'),
};

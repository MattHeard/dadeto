import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: ['src/logic/core/browser/inputHandlers/fileInputSettings.js'],
  ignorePatterns: [
    '**',
    '!src/logic/core/browser/inputHandlers/fileInputSettings.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/browser/inputHandlers/fileInputSettings.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: ['<rootDir>/test/browser/inputHandlers/fileInputSettings.test.js'],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/file-input-settings.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-file-input-settings-stryker'),
};

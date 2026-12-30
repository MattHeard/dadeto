import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/boundary/browser/realtime-voice.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!src/core/**',
    '!test/core/browser/parseJsonObjectOrDefault.test.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!test/toys/2026-05-07/realtimeVoicePrototype.test.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/browser/parseJsonObjectOrDefault.test.js',
        '<rootDir>/test/toys/2026-05-07/realtimeVoicePrototype.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/realtime-voice.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-realtime-voice-stryker'),
};

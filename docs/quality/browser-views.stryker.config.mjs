import os from 'node:os';
import path from 'node:path';
import base from '../../stryker.config.mjs';

export default {
  ...base,
  plugins: ['@stryker-mutator/jest-runner'],
  mutate: [
    'src/logic/core/browser/statsTopStories.js',
    'src/logic/core/browser/canvasShapes.js',
    'src/logic/core/browser/beta.js',
    'src/logic/core/browser/chat-view.js',
    'src/browser/openai-chat-renderer.js',
  ],
  ignorePatterns: [
    '**',
    '!src/logic/**',
    '!src/browser/openai-chat-renderer.js',
    '!test/core/browser/canvasShapes.test.js',
    '!test/core/browser/statsTopStories.test.js',
    '!test/core/browser/beta.test.js',
    '!test/core/browser/openai-chat-renderer-core.test.js',
    '!src/logic/core/local/logic-source-paths.js',
    '!jest.config.mjs',
    '!jest.mutation.config.mjs',
    '!package.json',
  ],
  jest: {
    ...base.jest,
    config: {
      testMatch: [
        '<rootDir>/test/core/browser/canvasShapes.test.js',
        '<rootDir>/test/core/browser/statsTopStories.test.js',
        '<rootDir>/test/core/browser/beta.test.js',
        '<rootDir>/test/core/browser/openai-chat-renderer-core.test.js',
      ],
    },
  },
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/browser-views.json' },
  thresholds: { break: 100, high: 100, low: 100 },
  ignoreStatic: false,
  tempDirName: path.join(os.tmpdir(), 'dadeto-browser-views-stryker'),
};

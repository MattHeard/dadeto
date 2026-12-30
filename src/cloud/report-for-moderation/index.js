import { getAllowedOrigins } from '../cors-config.js';
import { randomUUID } from 'node:crypto';
import { info } from 'firebase-functions/logger';
import {
  functions,
  express,
  cors,
  FieldValue,
  ensureFirebaseApp,
  getFirestoreInstance,
  getEnvironmentVariables,
} from './report-for-moderation-gcf.js';
import { runReportForModeration } from '../../core/cloud/report-for-moderation/run.js';
import { createEffectHttpBoundary } from '../allow-effects.js';
import { createReportModerationStartup } from './startup-effect-adapter.js';
import { registerHttpEndpoint } from '../http-endpoint-effect-adapter.js';
import { bindFundedReportWriter } from './funding.js';
import { addModerationReport, sendReportResponse } from './effect-adapters.js';

const { handle, handleReportForModeration } = createReportModerationStartup({
  ensureFirebaseApp,
  createEntrypoint: runReportForModeration,
  getAllowedOrigins,
  createHttpBoundary: createEffectHttpBoundary,
  addModerationReport,
  registerHttpEndpoint,
  sendResponse: sendReportResponse,
  bindFundedReportWriter,
  observeReport: observation => {
    info('Dendrite shadow intent observation', {
      event: 'dendrite.intent.observation',
      schemaVersion: 1,
      intentId: 'report-story-variant',
      attemptId: randomUUID(),
      ...observation,
    });
  },
  functions,
  express,
  cors,
  FieldValue,
  getFirestoreInstance,
  getEnvironmentVariables,
});

export { handle, handleReportForModeration };

import { randomUUID } from 'node:crypto';
import { info } from 'firebase-functions/logger';
import { initializeApp } from 'firebase-admin/app';
import { createEffectHttpBoundary, createEffectStartupBoundary } from '../allow-effects.js';
import * as cloud from './submit-new-story-gcf.js';
import { runSubmitNewStory } from '../../core/cloud/submit-new-story/run.js';
import { getAllowedOrigins } from './cors-config.js';
import {
  forwardSubmitNewStoryCorsError,
  logSubmitNewStory,
  saveSubmitNewStory,
  sendSubmitNewStoryResponse,
} from './effect-adapters.js';
import {
  bindSubmitNewStoryCorsErrorBoundary,
  ensureSubmitNewStoryFirebase,
  registerSubmitNewStoryEndpoint,
} from './startup-effect-adapter.js';

/** @param {import('../../types/allow-effects').AllowEffects} allowEffects Startup capability. */
export function createSubmitNewStoryStartup(allowEffects) {
  const { ensureFirebaseApp } = cloud.createFirebaseAppManager(permission => {
    void permission;
    return initializeApp();
  });
  ensureSubmitNewStoryFirebase(allowEffects, ensureFirebaseApp);
  const environment = cloud.getEnvironmentVariables();
  const db = cloud.getFirestoreInstance(allowEffects, {
    environment,
    ensureAppFn: () => {},
  });
  return runSubmitNewStory(allowEffects, {
    ...cloud,
    db,
    auth: cloud.getAuth(),
    getEnvironmentVariables: () => environment,
    getAllowedOrigins,
    saveSubmission: async (permission, database, id, data) => {
      const correlationId = randomUUID();
      const started = performance.now();
      let writeCompleted = false;
      try {
        await saveSubmitNewStory(permission, database, id, { ...data, shadowIntentId: correlationId });
        writeCompleted = true;
      } finally {
        info('Dendrite shadow intent observation', {
          event: 'dendrite.intent.observation',
          schemaVersion: 1,
          intentId: 'start-story',
          stage: 'enqueue',
          correlationId,
          attemptId: randomUUID(),
          writeCompleted,
          elapsedMs: Math.ceil(performance.now() - started),
        });
      }
    },
    sendResponse: sendSubmitNewStoryResponse,
    logInfo: (permission, ...values) => logSubmitNewStory(permission, console.info, ...values),
    logError: (permission, ...values) => logSubmitNewStory(permission, console.error, ...values),
    forwardCorsError: forwardSubmitNewStoryCorsError,
    bindCorsErrorBoundary: bindSubmitNewStoryCorsErrorBoundary,
    createEndpoint: registerSubmitNewStoryEndpoint,
  }, createEffectHttpBoundary);
}

export const handle = createEffectStartupBoundary(createSubmitNewStoryStartup).submitNewStory;

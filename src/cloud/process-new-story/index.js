import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { info } from 'firebase-functions/logger';
import { initializeApp } from 'firebase-admin/app';
import {
  functions,
  FieldValue,
  getFirestoreInstance,
  createFirebaseAppManager,
} from './process-new-story-gcf.js';
import {
  createEffectInvocationBoundary,
  createEffectStartupBoundary,
} from '../allow-effects.js';
import { createSubmissionBatch } from '../process-new-page/effect-adapters.js';
import { initializeFirebaseApp as initializeFirebaseAppEffect } from './startup-effect-adapter.js';
import { createProcessNewStoryHandle } from '../../core/cloud/process-new-story/process-new-story-core.js';

/** @type {AsyncLocalStorage<{ attemptedWrites: number, confirmedWrites: number }>} */
const writeCounts = new AsyncLocalStorage();

/** Wrap the Firestore batch for the current processor attempt. */
function createObservedBatch(db) {
  const batch = createSubmissionBatch(db);
  const counts = writeCounts.getStore();
  if (!counts) return batch;

  let queued = 0;
  return {
    set(...args) {
      const result = batch.set(...args);
      queued++;
      return result;
    },
    update(...args) {
      const result = batch.update(...args);
      queued++;
      return result;
    },
    async commit(permission) {
      counts.attemptedWrites += queued;
      const result = await batch.commit(permission);
      counts.confirmedWrites += queued;
      return result;
    },
  };
}

const handle = createEffectStartupBoundary(allowEffects => {
  const manager = createFirebaseAppManager(permission =>
    initializeFirebaseAppEffect(permission, initializeApp)
  );
  manager.ensureFirebaseApp(allowEffects);
  const db = getFirestoreInstance(allowEffects, { ensureAppFn: () => {} });
  return createProcessNewStoryHandle({
    functions,
    db,
    fieldValue: FieldValue,
    randomUUID,
    random: Math.random,
    createBatch: createObservedBatch,
    bindEffectInvocationBoundary: handler =>
      createEffectInvocationBoundary(async (permission, snapshot, context) => {
        const correlationId = snapshot?.get('shadowIntentId');
        if (
          typeof correlationId !== 'string' ||
          !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(correlationId)
        ) {
          return handler(permission, snapshot, context);
        }

        const started = performance.now();
        let completed = false;
        const counts = { attemptedWrites: 0, confirmedWrites: 0 };
        try {
          const result = await writeCounts.run(counts, () =>
            handler(permission, snapshot, context)
          );
          completed = true;
          return result;
        } finally {
          info('Dendrite shadow intent observation', {
            event: 'dendrite.intent.observation',
            schemaVersion: 1,
            intentId: 'start-story',
            stage: 'process',
            correlationId,
            attemptId: randomUUID(),
            completed,
            ...counts,
            elapsedMs: Math.ceil(performance.now() - started),
          });
        }
      }),
  });
});

export { handle };

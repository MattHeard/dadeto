import { createDendriteUsageFunding } from '../../core/cloud/billing/dendrite-usage-funding.js';
import { observePageFunding as observeSubmissionFunding } from '../process-new-page/marketing-shadow.js';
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
import { createObservedBatch, createStoryProcessingObserver } from '../../core/cloud/process-new-story/shadow.js';

const writeCounts = new AsyncLocalStorage();
const observeStoryProcessing = createStoryProcessingObserver(writeCounts, () => performance.now(), randomUUID, info);

const handle = createEffectStartupBoundary(allowEffects => {
  const manager = createFirebaseAppManager(permission =>
    initializeFirebaseAppEffect(permission, initializeApp)
  );
  manager.ensureFirebaseApp(allowEffects);
  const db = getFirestoreInstance(allowEffects, { ensureAppFn: () => {} });
  const funding = createDendriteUsageFunding(db);
  return createProcessNewStoryHandle({
    functions,
    db,
    fieldValue: FieldValue,
    randomUUID,
    random: Math.random,
    createBatch: database => createObservedBatch(createSubmissionBatch, writeCounts, database),
    bindEffectInvocationBoundary: handler =>
      createEffectInvocationBoundary(observeSubmissionFunding(
        observeStoryProcessing(handler),
        (id, outcome) => funding.resolve(id, outcome),
        error => { throw error; },
        id => db.collection('storyFormSubmissions').doc(id).get()
      )),
  });
});

export { handle };

import { createDendriteUsageFunding } from '../../core/cloud/billing/dendrite-usage-funding.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createMarketingLedger } from '../../core/cloud/billing/marketing-ledger-core.js';
import { observePageFunding } from './marketing-shadow.js';
import { info, warn } from 'firebase-functions/logger';
import { createObservedBatch, createObservedDocumentUpdate, createStoryProcessingObserver } from '../../core/cloud/process-new-story/shadow.js';
import { randomUUID } from 'node:crypto';
import functions from '../firebase-functions.js';
import { FieldValue } from 'firebase-admin/firestore';
import { getFirestoreInstance } from '../firestore.js';
import { createProcessNewPageHandler } from '../../core/cloud/process-new-page/process-new-page-core.js';
import {
  createEffectInvocationBoundary,
  createEffectStartupBoundary,
} from '../allow-effects.js';
import { getProcessNewPageStartupFirestore } from './startup-effect-adapter.js';
import { createSubmissionBatch, updateSubmissionDocument } from './effect-adapters.js';
const db = createEffectStartupBoundary(allowEffects =>
  getProcessNewPageStartupFirestore(allowEffects, getFirestoreInstance)
);
const writeCounts = new AsyncLocalStorage();
const observeProcessing = createStoryProcessingObserver(writeCounts, () => performance.now(), randomUUID, (message, event) =>
  info(message, { ...event, intentId: 'write-story-page' })
);
const processNewPage = createProcessNewPageHandler({
  db,
  fieldValue: FieldValue,
  randomUUID,
  random: Math.random,
})(createObservedDocumentUpdate(updateSubmissionDocument, writeCounts))(database =>
  createObservedBatch(createSubmissionBatch, writeCounts, database)
);
const ledger = createMarketingLedger(db);
const liveFunding = createDendriteUsageFunding(db);
const handleProcessNewPage = createEffectInvocationBoundary(
  observePageFunding(
    observeProcessing(processNewPage),
    (id, outcome, live) => live ? liveFunding.resolve(id, outcome) : ledger.resolve(id, outcome),
    error => warn('page marketing shadow settlement unavailable', { code: error?.code }),
    id => db.collection('pageFormSubmissions').doc(id).get()
  )
);
export const handle = functions
  .region('europe-west1')
  .firestore.document('pageFormSubmissions/{subId}')
  .onCreate((snap, context) => handleProcessNewPage(snap, context));
export { handleProcessNewPage };
export * from '../common-gcf.js';

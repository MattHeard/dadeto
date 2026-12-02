import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

/** @typedef {{objectsWritten: number, htmlBytesWritten: number, invalidationsAttempted: number, invalidationsAccepted: number, pointLookups: number, queries: number, documentsReturned: number}} ContentsUsage */
/** @type {AsyncLocalStorage<ContentsUsage>} */
export const contentsUsage = new AsyncLocalStorage();

/** @typedef {ContentsUsage & {correlationId: string, attemptId: string, completed: boolean, elapsedMs: number}} ContentsObservation */

/**
 * Register the render-contents Firestore and HTTP functions.
 * @param {import('../../../types/allow-effects').AllowEffects} allowEffects Permission to register cloud triggers.
 * @param {{region: (region: string) => {firestore: {document: (path: string) => {onCreate: (handler: (...args: never[]) => unknown) => unknown}}, https: {onRequest: (handler: (...args: never[]) => unknown) => unknown}}}} functions Cloud Functions API.
 * @param {(snapshot: import("firebase-admin/firestore").DocumentSnapshot, ...args: never[]) => unknown} onCreate Firestore handler.
 * @param {(...args: never[]) => unknown} onRequest HTTP handler.
 * @param {(observation: ContentsObservation) => void} [observe] Shadow event writer.
 * @returns {{handle: unknown, handleTrigger: unknown}} Registered function handles.
 */
export function registerRenderContentsTriggers(allowEffects, functions, onCreate, onRequest, observe) {
  void allowEffects;
  const region = functions.region('europe-west1');
  const handleCreate = observe
    ? async (snapshot, ...args) => {
        const correlationId = snapshot?.get('shadowIntentId');
        if (
          typeof correlationId !== 'string' ||
          !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(correlationId)
        ) {
          return onCreate(snapshot, ...args);
        }

        const started = performance.now();
        let completed = false;
        const usage = {
          pointLookups: 0,
          queries: 0,
          documentsReturned: 0,
          objectsWritten: 0,
          htmlBytesWritten: 0,
          invalidationsAttempted: 0,
          invalidationsAccepted: 0,
        };
        try {
          const result = await contentsUsage.run(usage, () =>
            onCreate(snapshot, ...args)
          );
          completed = true;
          return result;
        } finally {
          observe({
            correlationId,
            attemptId: randomUUID(),
            completed,
            ...usage,
            elapsedMs: Math.ceil(performance.now() - started),
          });
        }
      }
    : onCreate;
  const handle = region
    .firestore.document('stories/{storyId}')
    .onCreate(handleCreate);
  const handleTrigger = region.https.onRequest(onRequest);
  return { handle, handleTrigger };
}

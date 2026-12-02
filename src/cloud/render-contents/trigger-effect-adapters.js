import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

import { createContentsObserver } from '../../core/cloud/render-contents/shadow.js';

/** @type {AsyncLocalStorage<import('../../core/cloud/render-contents/shadow.js').ContentsUsage>} */
export const contentsUsage = new AsyncLocalStorage();
const observeContentsCreate = createContentsObserver(contentsUsage, randomUUID, () => performance.now());

/**
 * Register the render-contents Firestore and HTTP functions.
 * @param {import('../../../types/allow-effects').AllowEffects} allowEffects Permission to register cloud triggers.
 * @param {{region: (region: string) => {firestore: {document: (path: string) => {onCreate: (handler: (...args: never[]) => unknown) => unknown}}, https: {onRequest: (handler: (...args: never[]) => unknown) => unknown}}}} functions Cloud Functions API.
 * @param {import("../../core/cloud/render-contents/shadow.js").ContentsCreateHandler} onCreate Firestore handler.
 * @param {(...args: never[]) => unknown} onRequest HTTP handler.
 * @param {import("../../core/cloud/render-contents/shadow.js").ObserveContents} [observe] Shadow event writer.
 * @returns {{handle: unknown, handleTrigger: unknown}} Registered function handles.
 */
export function registerRenderContentsTriggers(allowEffects, functions, onCreate, onRequest, observe) {
  void allowEffects;
  const region = functions.region('europe-west1');
  const handleCreate = observe
    ? observeContentsCreate(onCreate, observe)
    : onCreate;
  const handle = region
    .firestore.document('stories/{storyId}')
    .onCreate(handleCreate);
  const handleTrigger = region.https.onRequest(onRequest);
  return { handle, handleTrigger };
}

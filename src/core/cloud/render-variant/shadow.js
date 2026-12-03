import { isStoryShadowId } from '../story-shadow.js';

/** @typedef {{attemptedWrites: number, confirmedWrites: number, objectsWritten: number, htmlBytesWritten: number}} VariantUsage */
/** @typedef {import('node:async_hooks').AsyncLocalStorage<VariantUsage>} UsageStore */
/** @typedef {ReturnType<typeof import('../story-shadow.js').createStoryStageObserver>} StageObserver */

/** @typedef {{before: {exists: boolean}, after: {exists: boolean, get: (field: string) => unknown}}} VariantWrite */

/**
 * Observe the initial variant write without reusing its provenance on updates.
 * @param {(change: VariantWrite) => unknown} handler Original trigger handler.
 * @param {(intent: string) => StageObserver} createObserver Stage observer factory.
 * @param {UsageStore} usageStore Attempt-local counts.
 * @returns {(change: VariantWrite) => unknown} Observed handler.
 */
export function observeInitialVariantWrite(
  handler,
  createObserver,
  usageStore
) {
  return change => {
    if (change.before.exists || !change.after.exists) return handler(change);
    const correlationId = change.after.get('shadowIntentId');
    const intent = change.after.get('shadowIntentType');
    if (
      !isStoryShadowId(correlationId) ||
      (intent !== 'start-story' && intent !== 'write-story-page')
    ) {
      return handler(change);
    }
    const observe = createObserver(intent);
    const usage = {
      attemptedWrites: 0,
      confirmedWrites: 0,
      objectsWritten: 0,
      htmlBytesWritten: 0,
    };
    return observe(
      'render-variant',
      correlationId,
      completed => ({ completed, ...usage }),
      () => usageStore.run(usage, () => handler(change))
    );
  };
}

/**
 * @param {UsageStore} usageStore Attempt-local counts.
 * @param {typeof import('../../../cloud/render-variant/effect-adapters.js').saveStorageFile} save Storage adapter.
 * @returns {typeof import('../../../cloud/render-variant/effect-adapters.js').saveStorageFile} Observed storage writer.
 */
export function observeVariantStorage(usageStore, save) {
  return async (permission, file, contents, options) => {
    const result = await save(permission, file, contents, options);
    const usage = usageStore.getStore();
    if (usage) {
      usage.objectsWritten++;
      usage.htmlBytesWritten += Buffer.byteLength(contents);
    }
    return result;
  };
}

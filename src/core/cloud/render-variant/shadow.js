import { createStoryStageObserver, isStoryShadowId } from '../story-shadow.js';

/** @typedef {{before: {exists: boolean}, after: {exists: boolean, get: (field: string) => unknown}}} VariantWrite */

/**
 * Observe the initial variant write without reusing its provenance on updates.
 * @param {(change: VariantWrite) => unknown} handler Original trigger handler.
 * @param {import('../story-shadow.js').EventWriter} info Event writer.
 * @param {() => string} randomUUID Attempt identifier.
 * @param {() => number} now Monotonic time.
 * @returns {(change: VariantWrite) => unknown} Observed handler.
 */
export function observeInitialVariantWrite(handler, info, randomUUID, now) {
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
    const observe = createStoryStageObserver(now, randomUUID, info, intent);
    return observe(
      'render-variant',
      correlationId,
      completed => ({ completed }),
      () => handler(change)
    );
  };
}

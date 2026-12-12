import { createStoryStageObserver } from '../../core/cloud/story-shadow.js';

/** @typedef {(permission: import('../../../types/allow-effects').AllowEffects, database: Record<string, any>, id: string, data: {authorId: string|null} & Record<string, unknown>) => Promise<void>} SaveSubmission */

/**
 * Wrap submission persistence with shadow accounting.
 * @param {SaveSubmission} saveSubmitNewStory Underlying writer.
 * @param {() => string} randomUUID Correlation and attempt IDs.
 * @param {() => number} now Monotonic time.
 * @param {(message: string, event: object) => void} info Telemetry sink.
 * @returns {SaveSubmission} Observed writer.
 */
export function createObservedSaveSubmission(
  saveSubmitNewStory,
  randomUUID,
  now,
  info
) {
  const observe = createStoryStageObserver(now, randomUUID, info);
  return async (permission, database, id, data) => {
    const correlationId = randomUUID();
    await observe(
      'enqueue',
      correlationId,
      writeCompleted => ({ writeCompleted }),
      () =>
        saveSubmitNewStory(permission, database, id, {
          ...data,
          shadowIntentId: correlationId,
        })
    );
  };
}

/** @typedef {(permission: import('../../../../types/allow-effects').AllowEffects, database: unknown, id: string, data: Record<string, unknown>) => Promise<void>} SaveSubmission */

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
  return async (permission, database, id, data) => {
    const correlationId = randomUUID();
    const started = now();
    let writeCompleted = false;
    try {
      await saveSubmitNewStory(permission, database, id, {
        ...data,
        shadowIntentId: correlationId,
      });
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
        elapsedMs: Math.ceil(now() - started),
      });
    }
  };
}

/** @typedef {(message: string, event: object) => void} EventWriter */

/**
 * Validate the opaque story correlation ID at the trigger boundary.
 * @param {unknown} value Stored correlation value.
 * @returns {value is string} Whether the value is a UUID.
 */
export function isStoryShadowId(value) {
  return (
    typeof value === 'string' &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
  );
}

/**
 * Bind logging and timing into one story stage observer.
 * @param {() => number} now Monotonic time.
 * @param {() => string} randomUUID Attempt identifier.
 * @param {EventWriter} info Log writer.
 * @param {string} [intentId] Originating writing intent.
 * @returns {(stage: string, correlationId: string, fields: (completed: boolean) => object, work: () => unknown) => Promise<unknown>} Stage observer.
 */
export function createStoryStageObserver(
  now,
  randomUUID,
  info,
  intentId = 'start-story'
) {
  return async (stage, correlationId, fields, work) => {
    const started = now();
    let completed = false;
    try {
      const result = await work();
      completed = true;
      return result;
    } finally {
      info('Dendrite shadow intent observation', {
        event: 'dendrite.intent.observation',
        schemaVersion: 1,
        intentId,
        stage,
        correlationId,
        attemptId: randomUUID(),
        ...fields(completed),
        elapsedMs: Math.ceil(now() - started),
      });
    }
  };
}

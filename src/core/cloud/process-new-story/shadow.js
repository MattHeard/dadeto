/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {import('firebase-admin/firestore').Firestore} Firestore */
/** @typedef {import('firebase-admin/firestore').DocumentReference} DocumentReference */
/** @typedef {import('firebase-admin/firestore').DocumentSnapshot} DocumentSnapshot */
/** @typedef {import('node:async_hooks').AsyncLocalStorage<{ attemptedWrites: number, confirmedWrites: number }>} WriteCounts */
/** @typedef {{set: (permission: AllowEffects, ref: DocumentReference, data: Record<string, unknown>) => unknown, update: (permission: AllowEffects, ref: DocumentReference, data: Record<string, unknown>) => unknown, commit: (permission: AllowEffects) => Promise<unknown>}} Batch */
/** @typedef {[AllowEffects, DocumentSnapshot | undefined, unknown]} InvocationArgs */

/**
 * Wrap the Firestore batch for the current processor attempt.
 * @param {(db: Firestore) => Batch} createSubmissionBatch Batch factory.
 * @param {WriteCounts} writeCounts Attempt counters.
 * @param {Firestore} db Firestore database.
 * @returns {Batch} Observed batch.
 */
export function createObservedBatch(createSubmissionBatch, writeCounts, db) {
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

/**
 * Bind attempt-local dependencies before wrapping a processor handler.
 * @param {WriteCounts} writeCounts Attempt counters.
 * @param {() => number} now Monotonic time.
 * @param {() => string} randomUUID Attempt identifier.
 * @param {(message: string, event: object) => void} info Telemetry sink.
 * @returns {(handler: (...args: InvocationArgs) => Promise<unknown>) => (...args: InvocationArgs) => Promise<unknown>} Handler wrapper.
 */
export function createStoryProcessingObserver(
  writeCounts,
  now,
  randomUUID,
  info
) {
  return handler =>
    async (...args) => {
      const [, snapshot] = args;
      const correlationId = snapshot?.get('shadowIntentId');
      if (
        typeof correlationId !== 'string' ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(correlationId)
      ) {
        return handler(...args);
      }

      const started = now();
      let completed = false;
      const counts = { attemptedWrites: 0, confirmedWrites: 0 };
      try {
        const result = await writeCounts.run(counts, () => handler(...args));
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
          elapsedMs: Math.ceil(now() - started),
        });
      }
    };
}

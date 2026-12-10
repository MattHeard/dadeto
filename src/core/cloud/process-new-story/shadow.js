import { createStoryStageObserver, isStoryShadowId } from '../story-shadow.js';

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {import('firebase-admin/firestore').Firestore} Firestore */
/** @typedef {import('firebase-admin/firestore').DocumentReference} DocumentReference */
/** @typedef {import('firebase-admin/firestore').DocumentSnapshot} DocumentSnapshot */
/** @typedef {import('node:async_hooks').AsyncLocalStorage<{ attemptedWrites: number, confirmedWrites: number }>} WriteCounts */
/** @typedef {{set: (permission: AllowEffects, ref: DocumentReference, data: Record<string, unknown>) => unknown, update: (permission: AllowEffects, ref: DocumentReference, data: Record<string, unknown>, precondition?: import('firebase-admin/firestore').Precondition) => unknown, commit: (permission: AllowEffects) => Promise<unknown>}} Batch */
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
  const observe = createStoryStageObserver(now, randomUUID, info);
  return handler =>
    (...args) => {
      const [, snapshot] = args;
      const correlationId = snapshot?.get('shadowIntentId');
      if (!isStoryShadowId(correlationId)) return handler(...args);

      const counts = { attemptedWrites: 0, confirmedWrites: 0 };
      return observe(
        'process',
        correlationId,
        completed => ({ completed, ...counts }),
        () => writeCounts.run(counts, () => handler(...args))
      );
    };
}

/**
 * Include a standalone document update in the attempt's write tally.
 * @param {Batch['update']} update Firestore write adapter.
 * @param {WriteCounts} writeCounts Attempt counters.
 * @returns {Batch['update']} Observed writer.
 */
export function createObservedDocumentUpdate(update, writeCounts) {
  return async (permission, reference, data, precondition) => {
    const counts = writeCounts.getStore();
    if (counts) counts.attemptedWrites++;
    const result = precondition
      ? await update(permission, reference, data, precondition)
      : await update(permission, reference, data);
    if (counts) counts.confirmedWrites++;
    return result;
  };
}

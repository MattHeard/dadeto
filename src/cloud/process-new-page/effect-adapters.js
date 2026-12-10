/** @typedef {import('../../../types/allow-effects').AllowEffects} AllowEffects */

/**
 * Mark a skipped submission as processed at the Firestore boundary.
 * @param {AllowEffects} allowEffects Permission for this trigger-time write.
 * @param {import('firebase-admin/firestore').DocumentReference} document Submission document.
 * @param {Record<string, unknown>} data Fields to write.
 * @param {import('firebase-admin/firestore').Precondition} [precondition] Expected submission version.
 * @returns {Promise<unknown>} Firestore update result.
 */
export function updateSubmissionDocument(
  allowEffects,
  document,
  data,
  precondition
) {
  void allowEffects;
  return precondition
    ? document.update(data, precondition)
    : document.update(data);
}

/**
 * Create a per-invocation batch facade whose mutating methods are authorized by
 * the trigger capability. The raw Firestore batch stays at the cloud boundary.
 * @param {AllowEffects} allowEffects Permission for this trigger's batch writes.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance.
 * @returns {{set: (allowEffects: AllowEffects, reference: import('firebase-admin/firestore').DocumentReference, data: Record<string, unknown>) => unknown, update: (allowEffects: AllowEffects, reference: import('firebase-admin/firestore').DocumentReference, data: Record<string, unknown>, precondition?: import('firebase-admin/firestore').Precondition) => unknown, commit: (allowEffects: AllowEffects) => Promise<unknown>}} Narrow permission-first batch facade.
 */
export function createSubmissionBatch(db) {
  const batch = db.batch();
  return {
    set: (allowEffects, reference, data) => {
      void allowEffects;
      return batch.set(reference, data);
    },
    update: (allowEffects, reference, data, precondition) => {
      void allowEffects;
      return precondition
        ? batch.update(reference, data, precondition)
        : batch.update(reference, data);
    },
    commit: allowEffects => {
      void allowEffects;
      return batch.commit();
    },
  };
}

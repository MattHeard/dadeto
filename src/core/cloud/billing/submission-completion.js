/**
 * Detect a submission whose writes must be safe under concurrent delivery.
 * @param {import('firebase-admin/firestore').DocumentSnapshot|null|undefined} snapshot Current submission.
 * @returns {boolean} Whether the submission uses live funding or a retry key.
 */
export function isKeyedSubmission(snapshot) {
  return (
    typeof snapshot?.get?.('requestFingerprint') === 'string' ||
    typeof snapshot?.get?.('fundedUsageAttemptId') === 'string'
  );
}

/**
 * Require the completion write to match the snapshot used to plan the work.
 * @param {import('firebase-admin/firestore').DocumentSnapshot|null|undefined} snapshot Current submission.
 * @returns {[]|[import('firebase-admin/firestore').Precondition]} Optional write precondition.
 */
export function submissionCompletionPrecondition(snapshot) {
  if (!isKeyedSubmission(snapshot)) return [];
  if (!snapshot?.updateTime)
    throw new Error('Keyed submission has no update time');
  return [{ lastUpdateTime: snapshot.updateTime }];
}

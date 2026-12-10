/**
 * Resolve funding from the committed outcome and recover it on event replay.
 * @param {Function} process Process the page submission.
 * @param {Function} resolve Resolve a shadow attempt.
 * @param {Function} report Report a shadow failure.
 * @param {Function} readSubmission Read the submission from the configured Firestore database.
 * @returns {Function} Funding-aware page processor.
 */
export function observePageFunding(process, resolve, report, readSubmission) {
  return async (permission, snapshot, context) => {
    const fundedId = snapshot?.get('fundedUsageAttemptId');
    if (typeof fundedId === 'string') {
      const current = await readSubmission(snapshot.id);
      const result = await process(permission, current, context);
      const completed = await readSubmission(snapshot.id);
      const outcome = completed.get('fundedUsageOutcome');
      if (outcome === 'settled' || outcome === 'released') {
        await resolve(fundedId, outcome, true);
      }
      return result;
    }
    if (typeof snapshot?.get('requestFingerprint') === 'string') {
      return process(permission, await readSubmission(snapshot.id), context);
    }
    const attemptId = snapshot?.get('marketingShadowAttemptId');
    if (typeof attemptId !== 'string') {
      return process(permission, snapshot, context);
    }
    const current = await readSubmission(snapshot.id).catch(report);
    const result = await process(permission, current ?? snapshot, context);
    try {
      const completed = await readSubmission(snapshot.id);
      const outcome = completed.get('marketingShadowOutcome');
      if (outcome === 'settled' || outcome === 'released') {
        await resolve(attemptId, outcome);
      }
    } catch (error) {
      report(error);
    }
    return result;
  };
}

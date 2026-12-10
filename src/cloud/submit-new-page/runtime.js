/**
 * Connect submit-new-page core dependencies to the cloud runtime.
 * @param {import('../../types/allow-effects').AllowEffects} allowEffects Startup permission.
 * @param {object} deps Cloud services and submit-new-page helpers.
 * @returns {ReturnType<import('../../core/cloud/submit-new-page/submit-new-page-core').createHandleSubmit>} Core request handler.
 */
export function createSubmitNewPageRuntime(allowEffects, deps) {
  const { ensureFirebaseApp } = deps.createFirebaseAppManager(
    permission => {
      void permission;
      return deps.initializeApp();
    }
  );
  deps.ensureFirebaseInitialized(allowEffects, ensureFirebaseApp);
  const db = deps.getFirestoreInstance(allowEffects);
  const auth = deps.getAuth();
  const save = (
    /** @type {import('../../../types/allow-effects').AllowEffects} */ permission,
    database,
    id,
    data
  ) => {
    void permission;
    return database.collection('pageFormSubmissions').doc(id).set(data);
  };
  const saveSubmission = deps.observeSubmission?.(save) ?? save;
  return deps.createHandleSubmit({
    ...(deps.hashUsageRequest && { hashUsageRequest: deps.hashUsageRequest }),
    verifyIdToken: token => auth.verifyIdToken(token),
    saveSubmission: (permission, id, data) =>
      saveSubmission(permission, db, id, data),
    randomUUID: () => deps.crypto.randomUUID(),
    serverTimestamp: () => deps.FieldValue.serverTimestamp(),
    parseIncomingOption: deps.parseIncomingOption,
    findExistingOption: parsed => deps.findExistingOption(db, parsed),
    findExistingPage: pageNumber => deps.findExistingPage(db, pageNumber),
  });
}

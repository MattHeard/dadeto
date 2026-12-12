/**
 * Read operator approval on every production request. The deployment switch
 * remains an independent emergency stop. Never cache approval on a warm instance.
 * @param {{collection: Function}} db Environment-specific Firestore.
 * @param {Record<string, string|undefined>} environment Deployment flags.
 * @returns {() => Promise<boolean>} Whether new purchases are allowed.
 */
export function createPurchaseControl(db, environment) {
  return async () => {
    if (environment.BILLING_ENABLED !== 'true') return false;
    if (environment.DENDRITE_ENVIRONMENT !== 'prod')
      return /^t-[a-f0-9]{8}$/.test(environment.DENDRITE_ENVIRONMENT ?? '');
    return readApproval(db).catch(() => false);
  };
}

/**
 * Require a successful provider scan within three scheduling intervals.
 * Use Firestore's clock for both the recorded scan and admission.
 * @param {Record<string,any>} snapshot Latest reconciliation summary.
 * @returns {boolean} Whether checkout can depend on the report.
 */
export function hasFreshAudit(snapshot) {
  const age = snapshot.readTime.toMillis() - snapshot.data()?.checkedAt;
  return Number.isSafeInteger(age) && age >= 0 && age <= 2700000;
}

/**
 * @param {{collection: Function}} db Runtime database.
 * @returns {Promise<boolean>} Current approval, independent stop and audit state.
 */
async function readApproval(db) {
  const controls = db.collection('billing-controls');
  const control = await controls.doc('purchases').get();
  if (control.data()?.enabled !== true) return false;
  const suspension = await controls.doc('suspension').get();
  if (suspension.exists !== false) return false;
  return hasFreshAudit(await controls.doc('audit').get());
}

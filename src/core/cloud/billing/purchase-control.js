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
    try {
      const control = await db
        .collection('billing-controls')
        .doc('purchases')
        .get();
      const suspension = await db
        .collection('billing-controls')
        .doc('suspension')
        .get();
      return control.data()?.enabled === true && suspension.exists === false;
    } catch {
      return false;
    }
  };
}

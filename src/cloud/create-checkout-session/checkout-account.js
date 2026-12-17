/** @typedef {import('../../../types/allow-effects').AllowEffects} AllowEffects */
/**
 * Resolve the verified customer's credit account without adopting a legacy balance.
 * @param {AllowEffects} permission Checkout write permission.
 * @param {import('@google-cloud/firestore').Firestore} db Checkout database.
 * @param {string} uid Verified Firebase UID.
 * @param {() => string} newId Server UUID generator.
 * @returns {Promise<{apiKeyUuid:string}|null>} Existing or newly linked account.
 */
export async function provisionCheckoutAccount(permission, db, uid, newId) {
  void permission;
  if (
    !uid ||
    uid.includes('/') ||
    ['.', '..'].includes(uid) ||
    /^__.*__$/.test(uid)
  )
    return null;
  const owner = db.collection('api-key-ownership').doc(uid);
  const customer = db.collection('billing-customers').doc(uid);
  return db.runTransaction(async tx => {
    const current = await tx.get(owner);
    const linked = await tx.get(customer);
    if (current.exists) {
      const apiKeyUuid = current.get('apiKeyUuid');
      if (
        typeof apiKeyUuid !== 'string' ||
        !apiKeyUuid.trim() ||
        apiKeyUuid.includes('/')
      )
        return null;
      if (
        linked.exists &&
        (linked.get('apiKeyUuid') !== apiKeyUuid || linked.get('uid') !== uid)
      )
        return null;
      return { apiKeyUuid };
    }
    if (linked.exists) return null;
    const apiKeyUuid = newId();
    tx.create(db.collection('api-key-credit').doc(apiKeyUuid), { credit: 0 });
    tx.create(owner, { apiKeyUuid });
    return { apiKeyUuid };
  });
}

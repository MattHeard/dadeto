import { ADMIN_UID } from '../../core/commonCore.js';

/**
 * Limit first-checkout provisioning to the verified production operator.
 * @param {string|undefined} environment Deployment environment.
 * @param {string} uid Firebase UID from the verified token.
 * @returns {boolean} Whether a new operator account may be created.
 */
export function isBetaOperator(environment, uid) {
  return environment === 'prod' && uid === ADMIN_UID;
}

/** @typedef {import('../../../types/allow-effects').AllowEffects} AllowEffects */
/**
 * Resolve the verified operator's credit account without adopting a legacy balance.
 * @param {AllowEffects} permission Checkout write permission.
 * @param {import('@google-cloud/firestore').Firestore} db Checkout database.
 * @param {string} uid Verified Firebase UID.
 * @param {() => string} newId Server UUID generator.
 * @returns {Promise<{apiKeyUuid:string}|null>} Existing or newly linked account.
 */
export async function provisionOperatorAccount(permission, db, uid, newId) {
  void permission;
  const owner = db.collection('api-key-ownership').doc(uid);
  const customer = db.collection('billing-customers').doc(uid);
  return db.runTransaction(async tx => {
    const current = await tx.get(owner);
    if (current.exists) {
      const apiKeyUuid = current.get('apiKeyUuid');
      return typeof apiKeyUuid === 'string' ? { apiKeyUuid } : null;
    }
    if ((await tx.get(customer)).exists) return null;
    const apiKeyUuid = newId();
    tx.create(db.collection('api-key-credit').doc(apiKeyUuid), { credit: 0 });
    tx.create(owner, { apiKeyUuid });
    return { apiKeyUuid };
  });
}

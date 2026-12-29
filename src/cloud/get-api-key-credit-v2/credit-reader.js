import {
  getApiKeyCreditDocument,
  resolveCreditFromSnapshot,
} from '../../core/cloud/get-api-key-credit-v2/get-api-key-credit-v2-core.js';

/**
 * @param {import('@google-cloud/firestore').Firestore} db Firestore connection.
 * @returns {(uuid: string) => Promise<number>} Balance lookup for the supplied API key.
 */
export function createFetchCredit(db) {
  return async uuid => {
    const snapshot = await getApiKeyCreditDocument(db, uuid).get();
    return resolveCreditFromSnapshot(snapshot);
  };
}

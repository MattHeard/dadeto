import { createDb } from './create-db.js';
import { assertFunction } from '../core/index.js';
import { createCreditRequestHandler } from '../core/cloud/get-api-key-credit/get-api-key-credit-core.js';

/**
 * Instantiate a Firestore client using the supplied constructor.
 * @param {typeof import('@google-cloud/firestore').Firestore} FirestoreConstructor Firestore constructor.
 * @returns {import('@google-cloud/firestore').Firestore} Initialized Firestore client.
 */
export function createFirestore(FirestoreConstructor) {
  assertFunction(FirestoreConstructor, 'FirestoreConstructor');

  return createDb(FirestoreConstructor);
}

/**
 * Create a memoized async getter for a Firestore instance.
 * @param {typeof import('@google-cloud/firestore').Firestore} FirestoreConstructor Firestore constructor.
 * @returns {() => Promise<import('@google-cloud/firestore').Firestore>} Memoized Firestore accessor.
 */
function createGetFirestoreInstance(FirestoreConstructor) {
  /** @type {import('@google-cloud/firestore').Firestore | undefined} */
  let firestoreInstance;

  return async function getFirestoreInstance() {
    if (!firestoreInstance) {
      firestoreInstance = createFirestore(FirestoreConstructor);
    }

    return firestoreInstance;
  };
}

/**
 * Bind the credit endpoint to one lazily constructed client per handler.
 * @param {Omit<Parameters<typeof createCreditRequestHandler>[0], 'getFirestoreInstance'> & {Firestore: typeof import('@google-cloud/firestore').Firestore}} dependencies Cloud dependencies.
 * @returns {ReturnType<typeof createCreditRequestHandler>} HTTP handler.
 */
export function createGetApiKeyCreditExpressHandle({ Firestore, ...effects }) {
  return createCreditRequestHandler({
    ...effects,
    getFirestoreInstance: createGetFirestoreInstance(Firestore),
  });
}

import { parseDatabaseId } from '../logic/boundary/cloud/database-id.js';

/**
 * Create a Firestore database instance using the provided constructor.
 * @param {new (...args: unknown[]) => import('@google-cloud/firestore').Firestore} FirestoreCtor Firestore constructor.
 * @param {Record<string, string | undefined>} [environment] Runtime environment variables.
 * @returns {import('@google-cloud/firestore').Firestore} Firestore database instance.
 */
export function createDb(FirestoreCtor, environment = process.env) {
  const databaseId = parseDatabaseId(environment);
  return databaseId === undefined
    ? new FirestoreCtor()
    : new FirestoreCtor({ databaseId });
}

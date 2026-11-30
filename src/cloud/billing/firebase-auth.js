import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

/**
 * Verify a Firebase ID token using the default app for this Cloud Function.
 * @param {string} token Firebase ID token.
 * @returns {ReturnType<import('firebase-admin/auth').Auth['verifyIdToken']>} Verified identity.
 */
export function verifyBillingIdToken(token) {
  const app =
    getApps().find(candidate => candidate.name === '[DEFAULT]') ??
    initializeApp();
  return getAuth(app).verifyIdToken(token);
}

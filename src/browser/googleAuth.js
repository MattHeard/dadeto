import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import {
  createGoogleAuthModule,
  isAdminWithDeps,
  setupFirebase,
} from '../core/browser/admin-core.js';
import { createLoadStaticConfig } from '../core/browser/load-static-config-core.js';
import {
  getCachedAuthorUuid,
  installAuthorUuidCaching,
  refreshCachedAuthorUuid,
} from '../core/browser/google-auth-cache.js';
import { getIdToken } from '../core/browser/browser-core.js';
import { bindEffectBoundary, createEffectFetchFn } from './allow-effects.js';
import { createEffectStorage } from './effect-adapters.js';
const effectStorage = createEffectStorage(sessionStorage);
setupFirebase(initializeApp);
const loadStaticConfig = createLoadStaticConfig({
  fetchFn: createEffectFetchFn(globalThis.fetch.bind(globalThis)),
  bindEffectBoundary,
  warn: console.warn.bind(console),
});
async function fetchAuthorProfile(url, options) {
  const response = await globalThis.fetch(url, options);
  if (response.status === 402) {
    alert('Insufficient credits to load your author profile. Add credits or try again after midnight UTC.');
  }
  return response;
}
const handle = installAuthorUuidCaching(
  createGoogleAuthModule(
    {
      getAuthFn: getAuth,
      storage: sessionStorage,
      globalScope: globalThis,
      signInWithCredential,
    },
    { consoleObj: console, Provider: GoogleAuthProvider }
  ),
  effectStorage,
  {
    fetchFn: createEffectFetchFn(fetchAuthorProfile),
    getAuthorUuidUrl: () =>
      loadStaticConfig().then(config => config.getAuthorUuidUrl || ''),
  },
  {
    isInternalOrigin: () =>
      /^10\.132\.0\.\d+$/.test(globalThis?.location?.hostname || ''),
    bindEffectBoundary,
  }
);

function isInternalPlaywrightOrigin(globalScope) {
  const hostname = globalScope?.location?.hostname;
  return typeof hostname === 'string' && /^10\.132\.0\.\d+$/.test(hostname);
}
export { handle };
export const initGoogleSignIn = async options => {
  if (isInternalPlaywrightOrigin(globalThis)) return;
  return handle.initGoogleSignIn(options);
};
export async function signOut() {
  await handle.signOut();
}
export const isAdmin = () => isAdminWithDeps(sessionStorage, JSON, atob);
export const getAuthorUuid = () => getCachedAuthorUuid(sessionStorage);
export const refreshAuthorUuid = () =>
  refreshCachedAuthorUuid({
    storage: effectStorage,
    fetchFn: createEffectFetchFn(fetchAuthorProfile),
    bindEffectBoundary,
    getAuthorUuidUrl: () =>
      loadStaticConfig().then(config => config.getAuthorUuidUrl || ''),
  });
export { getIdToken };

// Billing must never silently switch to a different Firebase user from another tab.
export async function getBillingToken(forceRefresh = false) {
  const cached = getIdToken();
  if (!cached || isInternalPlaywrightOrigin(globalThis)) return cached;
  try {
    const auth = getAuth();
    await auth.authStateReady();
    const user = auth.currentUser;
    const payload = cached.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    if (!user || JSON.parse(atob(payload)).sub !== user.uid) return null;
    const token = await user.getIdToken(forceRefresh);
    if (user !== auth.currentUser || getIdToken() !== cached) return null;
    return token;
  } catch {
    return null;
  }
}

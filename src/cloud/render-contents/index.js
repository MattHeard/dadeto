import { info } from 'firebase-functions/logger';
import {functions, Storage, getAuth, ensureFirebaseApp, getFirestoreInstance, ADMIN_UID, fetchFn, bindEffectBoundary, effectFetchFn, createSaveRenderedPage, crypto, getEnvironmentVariables} from './render-contents-gcf.js';
import {setHttpResponseHeader, sendHttpResponse, logRenderContentsError} from './response-effects.js';
import { createRenderContentsEntrypoint } from '../../core/cloud/render-contents/index.js';
import { createObservedContentsEffects, createObservedContentsRegistration } from '../../core/cloud/render-contents/shadow.js';
import { createRenderContentsStartup } from './startup-effect-adapter.js';
import { contentsUsage, registerRenderContentsTriggers } from './trigger-effect-adapters.js';

const entrypoint = createRenderContentsStartup({
  ensureFirebaseApp,
  getFirestoreInstance,
  createEntrypoint: createRenderContentsEntrypoint,
  registerTriggers: createObservedContentsRegistration(registerRenderContentsTriggers, info),
  functions,
  Storage,
  getAuth,
  ADMIN_UID,
  fetchFn,
  bindEffectBoundary,
  setHttpResponseHeader,
  sendHttpResponse,
  logError: logRenderContentsError,
  ...createObservedContentsEffects({ contentsUsage, effectFetchFn, createSaveRenderedPage }),
  crypto,
  getEnvironmentVariables,
});

export const {
  handle,
  handleTrigger,
  render,
  fetchTopStoryIds,
  fetchStoryInfo,
  handleRenderRequest,
} = entrypoint;
export { buildHtml } from '../../core/cloud/render-contents/render-contents-core.js';

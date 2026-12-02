import { info } from 'firebase-functions/logger';
import {functions, Storage, getAuth, ensureFirebaseApp, getFirestoreInstance, ADMIN_UID, fetchFn, bindEffectBoundary, effectFetchFn, createSaveRenderedPage, crypto, getEnvironmentVariables} from './render-contents-gcf.js';
import {setHttpResponseHeader, sendHttpResponse, logRenderContentsError} from './response-effects.js';
import { createRenderContentsEntrypoint } from '../../core/cloud/render-contents/index.js';
import { createRenderContentsStartup } from './startup-effect-adapter.js';
import { contentsUsage, registerRenderContentsTriggers } from './trigger-effect-adapters.js';

const entrypoint = createRenderContentsStartup({
  ensureFirebaseApp,
  getFirestoreInstance,
  createEntrypoint: createRenderContentsEntrypoint,
  registerTriggers: (permission, runtime, onCreate, onRequest) =>
    registerRenderContentsTriggers(permission, runtime, onCreate, onRequest, observation => {
      info('Dendrite shadow intent observation', {
        event: 'dendrite.intent.observation',
        schemaVersion: 1,
        intentId: 'start-story',
        stage: 'render-contents',
        ...observation,
      });
    }),
  functions,
  Storage,
  getAuth,
  ADMIN_UID,
  fetchFn,
  bindEffectBoundary,
  setHttpResponseHeader,
  sendHttpResponse,
  logError: logRenderContentsError,
  effectFetchFn: async (permission, url, init) => {
    const usage = contentsUsage.getStore();
    if (usage) usage.invalidationsAttempted++;
    const response = await effectFetchFn(permission, url, init);
    if (usage && response.ok) usage.invalidationsAccepted++;
    return response;
  },
  observeRead: (kind, documents) => {
    const usage = contentsUsage.getStore();
    if (usage) {
      if (kind === 'point') usage.pointLookups++;
      else usage.queries++;
      usage.documentsReturned += documents;
    }
  },
  createSaveRenderedPage: (storage, bucket) => {
    const savePage = createSaveRenderedPage(storage, bucket);
    return async (permission, path, html, options) => {
      const result = await savePage(permission, path, html, options);
      const usage = contentsUsage.getStore();
      if (usage) {
        usage.objectsWritten++;
        usage.htmlBytesWritten += Buffer.byteLength(html);
      }
      return result;
    };
  },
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

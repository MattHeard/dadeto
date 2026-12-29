import { getAuthorizationHeader } from '../../core/cloud/submit-shared.js';
import {
  createResolveApiKeyUuid,
  createPaymentWebhookHandler,
} from '../../core/cloud/payment-webhook/core.js';
import { createProcessNewStoryHandler } from '../../core/cloud/process-new-story/process-new-story-core.js';
import { createProcessNewPageHandler } from '../../core/cloud/process-new-page/process-new-page-core.js';
import {
  createHandleSubmit,
  parseIncomingOption,
} from '../../core/cloud/submit-new-page/submit-new-page-core.js';
import { createRenderContents } from '../../core/cloud/render-contents/render-contents-core.js';
import {
  createRenderVariant,
  createHandleVariantWrite,
} from '../../core/cloud/render-variant/render-variant-core.js';
import { createGenerateStatsCore } from '../../core/cloud/generate-stats/generate-stats-core.js';
import { createSubmitNewStoryResponder } from '../../core/cloud/submit-new-story/submit-new-story-core.js';
import {
  createApplyCreditEvent,
  getApiKeyCreditDocument,
  resolveCreditFromSnapshot,
  createFetchCreditEvents,
  createGetApiKeyCreditV2Handler,
  extractUuid,
} from '../../core/cloud/get-api-key-credit-v2/get-api-key-credit-v2-core.js';

/** @type {import('../../core/local/gcp-simulator/simulator.js').CloudHandlers} */
export const cloudHandlers = {
  getAuthorizationHeader,
  createResolveApiKeyUuid,
  createPaymentWebhookHandler,
  createProcessNewStoryHandler,
  createProcessNewPageHandler,
  createHandleSubmit,
  parseIncomingOption,
  createRenderContents,
  createRenderVariant,
  createHandleVariantWrite,
  createGenerateStatsCore,
  createSubmitNewStoryResponder,
  createApplyCreditEvent,
  createFetchCredit: db => uuid =>
    getApiKeyCreditDocument(db, uuid).get().then(resolveCreditFromSnapshot),
  createFetchCreditEvents,
  createGetApiKeyCreditV2Handler,
  extractUuid,
};

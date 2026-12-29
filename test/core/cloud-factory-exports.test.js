import { createFetchCredit } from '../../src/cloud/get-api-key-credit-v2/credit-reader.js';
import { expect, it } from '@jest/globals';
import { createGenerateStatsCore } from '../../src/core/cloud/generate-stats/generate-stats-core.js';
import { createProcessNewPageHandler } from '../../src/core/cloud/process-new-page/process-new-page-core.js';
import { createProcessNewStoryHandler } from '../../src/core/cloud/process-new-story/process-new-story-core.js';
import { createSubmitNewStoryResponder } from '../../src/core/cloud/submit-new-story/submit-new-story-core.js';
import { createHandleSubmit } from '../../src/core/cloud/submit-new-page/submit-new-page-core.js';
import { createRenderContents } from '../../src/core/cloud/render-contents/render-contents-core.js';
import { createRenderVariant } from '../../src/core/cloud/render-variant/render-variant-core.js';
import { createPaymentWebhookHandler } from '../../src/core/cloud/payment-webhook/core.js';
import { createApplyCreditEvent } from '../../src/core/cloud/get-api-key-credit-v2/get-api-key-credit-v2-core.js';

it.each([
  createGenerateStatsCore,
  createProcessNewPageHandler,
  createProcessNewStoryHandler,
  createSubmitNewStoryResponder,
  createHandleSubmit,
  createRenderContents,
  createRenderVariant,
  createPaymentWebhookHandler,
  createApplyCreditEvent,
  createFetchCredit,
])('exports a callable cloud factory %p', factory => {
  expect(typeof factory).toBe('function');
});

import { describe, expect, it } from '@jest/globals';

describe('cloud factory exports', () => {
  it('exposes the cloud factories used by adapters', async () => {
    const generateStatsModule = await import(
      '../../src/core/cloud/generate-stats/generate-stats-core.js'
    );
    const processNewPageModule = await import(
      '../../src/core/cloud/process-new-page/process-new-page-core.js'
    );
    const submitNewStoryModule = await import(
      '../../src/core/cloud/submit-new-story/submit-new-story-core.js'
    );
    const renderVariantModule = await import(
      '../../src/core/cloud/render-variant/render-variant-core.js'
    );
    const paymentWebhookModule = await import(
      '../../src/core/payment-webhook-core.js'
    );

    expect(generateStatsModule).toHaveProperty('createGenerateStatsCore');
    expect(processNewPageModule).toHaveProperty('createProcessNewPageHandler');
    expect(submitNewStoryModule).toHaveProperty(
      'createSubmitNewStoryResponder'
    );
    expect(renderVariantModule).toHaveProperty('createRenderVariant');
    expect(paymentWebhookModule).toHaveProperty('createPaymentWebhookHandler');
  });
});

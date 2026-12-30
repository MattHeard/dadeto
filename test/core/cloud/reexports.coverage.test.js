import * as firestoreHelpers from '../../../src/core/cloud/firestore-helpers.js';
import * as getModerationVariantCors from '../../../src/core/cloud/get-moderation-variant/get-moderation-variant-core.js';
import * as submitNewPageHelpers from '../../../src/core/cloud/submit-new-page/submit-new-page-core.js';

describe('cloud module interfaces', () => {
  test('expose expected query and submission functions', () => {
    expect(typeof firestoreHelpers.buildPageByNumberQuery).toBe('function');
    expect(typeof firestoreHelpers.buildVariantByNameQuery).toBe('function');
    expect(typeof getModerationVariantCors.isAllowedOrigin).toBe('function');
    expect(typeof submitNewPageHelpers.parseIncomingOption).toBe('function');
    expect(typeof submitNewPageHelpers.findExistingOption).toBe('function');
    expect(typeof submitNewPageHelpers.findExistingPage).toBe('function');
  });
});

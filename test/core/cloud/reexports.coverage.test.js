import * as jsonValueHelpers from '../../../src/core/browser/jsonValueHelpers.js';
import * as firestoreHelpers from '../../../src/core/cloud/firestore-helpers.js';
import * as getModerationVariantCors from '../../../src/core/cloud/get-moderation-variant/cors.js';
import * as submitNewPageHelpers from '../../../src/core/cloud/submit-new-page/helpers.js';

describe('core cloud/browser re-export modules', () => {
  test('re-export wrappers expose expected symbols', () => {
    expect(typeof jsonValueHelpers.parseJsonObject).toBe('function');
    expect(typeof firestoreHelpers.buildPageByNumberQuery).toBe('function');
    expect(typeof firestoreHelpers.buildVariantByNameQuery).toBe('function');
    expect(typeof getModerationVariantCors.isAllowedOrigin).toBe('function');
    expect(typeof submitNewPageHelpers.parseIncomingOption).toBe('function');
    expect(typeof submitNewPageHelpers.findExistingOption).toBe('function');
    expect(typeof submitNewPageHelpers.findExistingPage).toBe('function');
  });
});

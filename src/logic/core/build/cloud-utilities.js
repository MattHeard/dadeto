// Shared utility files that need to be copied to all function directories
export const sharedUtilityFiles = /** @type {const} */ ([
  'submit-shared.js',
  'response-utils.js',
  'request-normalization.js',
  'responder-utils.js',
  'auth-helpers.js',
  'allowed-origins.js',
  'http-method-guard.js',
  'firestore-helpers.js',
]);

/**
 * Root-level copies whose index import must resolve within the package.
 * @type {readonly (typeof sharedUtilityFiles)[number][]}
 */
export const utilityIndexRewrites = ['auth-helpers.js', 'submit-shared.js'];

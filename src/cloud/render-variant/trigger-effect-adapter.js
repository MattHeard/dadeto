import { observeInitialVariantWrite } from '../../core/cloud/render-variant/shadow.js';

/**
 * Register the render-variant Firestore trigger.
 * @param {import('../../../types/allow-effects').AllowEffects} allowEffects Startup permission.
 * @param {{ functions: { region: (name: string) => { firestore: { document: (path: string) => { onWrite: (handler: (change: unknown) => unknown) => unknown } } } }, region: string, documentPath: string, handler: (change: unknown) => unknown }} options Trigger configuration.
 * @returns {unknown} Registered Cloud Function.
 */
export function registerVariantWriteTrigger(allowEffects, options) {
  void allowEffects;
  return options.functions
    .region(options.region)
    .firestore.document(options.documentPath)
    .onWrite(change => options.handler(change));
}

/**
 * @param {import('../../core/cloud/story-shadow.js').EventWriter} info Observation writer.
 * @param {() => string} randomUUID Attempt identifier.
 * @returns {typeof registerVariantWriteTrigger} Observed registration.
 */
export function createObservedVariantRegistration(info, randomUUID) {
  return (permission, options) => {
    const observe = observeInitialVariantWrite(options.handler, info, randomUUID, () => performance.now());
    return registerVariantWriteTrigger(permission, {
      ...options,
      handler: change => observe(/** @type {import('../../core/cloud/render-variant/shadow.js').VariantWrite} */ (change)),
    });
  };
}

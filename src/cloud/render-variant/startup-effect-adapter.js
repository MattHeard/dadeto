import { runRenderVariant } from '../../core/cloud/render-variant/run.js';
import {
  createTreeVisibilityRegenerationRunner,
  createTreeVisibilityRegenerationHandlers,
  createTreeVisibilityRegenerationHandles,
} from '../../core/cloud/tree-visibility/run.js';
import { createEffectStartupBoundary } from '../allow-effects.js';
import { initializeRenderVariantFirebase } from './firebase-startup-effect-adapter.js';
import { registerVariantWriteTrigger } from './trigger-effect-adapter.js';
import { createTreeVisibilityRegistrationAdapters } from './tree-visibility-effect-adapters.js';

/**
 * Compose all render-variant startup exports inside one capability scope.
 * @param {object} dependencies Cloud and render dependencies.
 * @returns {unknown} Render and tree-regeneration Cloud Function exports.
 */
export function createRenderVariantStartup(dependencies) {
  const deps = /** @type {any} */ (dependencies);
  return createEffectStartupBoundary(allowEffects => {
    initializeRenderVariantFirebase(allowEffects, deps.ensureFirebaseApp);
    const db = deps.getFirestoreInstance(allowEffects, { ensureAppFn: () => {} });
    const renderRuntime = runRenderVariant({
      ...deps,
      db,
      startupAllowEffects: allowEffects,
      registerVariantWriteTrigger: deps.registerVariantWriteTrigger ?? registerVariantWriteTrigger,
    });
    const runRegeneration = createTreeVisibilityRegenerationRunner(
      permission =>
        deps.getFirestoreInstance(permission, { ensureAppFn: () => {} }),
      renderRuntime.render,
      deps.logError
    );
    const handlers = createTreeVisibilityRegenerationHandlers(
      deps.bindEffectBoundary,
      runRegeneration,
      deps.sendTreeVisibilityResponse
    );
    const { registerScheduled, registerHttp } =
      createTreeVisibilityRegistrationAdapters(deps.functions);
    const regenerationHandles = createTreeVisibilityRegenerationHandles(
      allowEffects,
      registerScheduled,
      registerHttp,
      handlers
    );
    return { ...renderRuntime, regenerationHandles };
  });
}

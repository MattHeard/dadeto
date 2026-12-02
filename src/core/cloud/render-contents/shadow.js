/** @typedef {{objectsWritten: number, htmlBytesWritten: number, invalidationsAttempted: number, invalidationsAccepted: number, pointLookups: number, queries: number, documentsReturned: number}} ContentsUsage */
/** @typedef {ContentsUsage & {correlationId: string, attemptId: string, completed: boolean, elapsedMs: number}} ContentsObservation */
/** @typedef {(observation: ContentsObservation) => void} ObserveContents */
/** @typedef {(snapshot: import('firebase-admin/firestore').DocumentSnapshot, context?: unknown) => unknown} ContentsCreateHandler */

/**
 * @param {import('node:async_hooks').AsyncLocalStorage<ContentsUsage>} contentsUsage Attempt-local counters.
 * @param {() => string} randomUUID Attempt identifier.
 * @param {() => number} now Monotonic time.
 * @returns {(onCreate: ContentsCreateHandler, observe: ObserveContents) => ContentsCreateHandler} Observed Firestore render.
 */
export function createContentsObserver(contentsUsage, randomUUID, now) {
  return (onCreate, observe) => async (snapshot, context) => {
    const correlationId = snapshot?.get('shadowIntentId');
    if (
      typeof correlationId !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(correlationId)
    ) {
      return onCreate(snapshot, context);
    }

    const started = now();
    let completed = false;
    const usage = {
      pointLookups: 0,
      queries: 0,
      documentsReturned: 0,
      objectsWritten: 0,
      htmlBytesWritten: 0,
      invalidationsAttempted: 0,
      invalidationsAccepted: 0,
    };
    try {
      const result = await contentsUsage.run(usage, () =>
        onCreate(snapshot, context)
      );
      completed = true;
      return result;
    } finally {
      observe({
        correlationId,
        attemptId: randomUUID(),
        completed,
        ...usage,
        elapsedMs: Math.ceil(now() - started),
      });
    }
  };
}

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {(permission: AllowEffects, url: string, init?: object) => Promise<{ok: boolean, status: number}>} InvalidationFetch */
/** @typedef {(storage: unknown, bucket: string) => (permission: AllowEffects, path: string, html: string, options: object) => Promise<unknown>} CreateSavePage */

/**
 * Compose the render output adapters with attempt-local counters.
 * @param {{contentsUsage: import('node:async_hooks').AsyncLocalStorage<ContentsUsage>, effectFetchFn: InvalidationFetch, createSaveRenderedPage: CreateSavePage}} deps Storage and invalidation effects.
 * @returns {{effectFetchFn: InvalidationFetch, observeRead: (kind: 'point' | 'query', documents: number) => void, createSaveRenderedPage: CreateSavePage}} Observed effects.
 */
export function createObservedContentsEffects({
  contentsUsage,
  effectFetchFn,
  createSaveRenderedPage,
}) {
  return {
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
  };
}

/**
 * Register a structured event writer for the Firestore create path.
 * @param {typeof import('../../../cloud/render-contents/trigger-effect-adapters.js').registerRenderContentsTriggers} register Trigger registration.
 * @param {(message: string, event: object) => void} info Telemetry sink.
 * @returns {typeof import('../../../cloud/render-contents/trigger-effect-adapters.js').registerRenderContentsTriggers} Registration with shadow telemetry.
 */
export function createObservedContentsRegistration(register, info) {
  return (permission, runtime, onCreate, onRequest) =>
    register(permission, runtime, onCreate, onRequest, observation => {
      info('Dendrite shadow intent observation', {
        event: 'dendrite.intent.observation',
        schemaVersion: 1,
        intentId: 'start-story',
        stage: 'render-contents',
        ...observation,
      });
    });
}

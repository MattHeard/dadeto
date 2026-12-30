import {
  createCorsOptions,
  createHandleReportForModeration,
  createReportForModerationHandler,
} from './report-for-moderation-core.js';
/** @typedef {{status: number|null, lookupCompleted: boolean, writeCompleted: boolean, elapsedMs: number}} ReportObservation */
/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */

/** @typedef {import('firebase-admin/firestore').CollectionReference & { add: (report: Record<string, unknown>) => Promise<unknown> }} ModerationReportsCollection */

/**
 * Wire the report-for-moderation cloud function.
 * @param {AllowEffects} startupAllowEffects Permission for startup effects.
 * @param {{
 *   functions: { region: (region: string) => { https: { onRequest: (handler: unknown) => unknown } } },
 *   express: (() => { use: (middleware: unknown) => void, all: (path: string, handler: unknown) => void }) & { json: () => unknown },
 *   cors: (options: unknown) => unknown,
 *   FieldValue: { serverTimestamp: () => unknown },
 *   db: import('firebase-admin/firestore').Firestore,
 *   registerHttpEndpoint: typeof import('../../../cloud/http-endpoint-effect-adapter.js').registerHttpEndpoint,
 *   addModerationReport: (permission: AllowEffects, collection: ModerationReportsCollection, report: Record<string, unknown>) => Promise<void>,
 *   sendResponse: typeof import('../../../cloud/report-for-moderation/effect-adapters.js').sendReportResponse,
 *   createHttpBoundary: typeof import('../../../cloud/allow-effects.js').createEffectHttpBoundary,
 *   bindFundedReportWriter?: (db: import('firebase-admin/firestore').Firestore, request: object, environment: Record<string, unknown>) => import('./report-for-moderation-core.js').ModerationReportWriter|undefined,
 *   observeReport?: (observation: ReportObservation) => void,
 *   getEnvironmentVariables: () => Record<string, unknown>,
 *   getAllowedOrigins: (environment: Record<string, unknown>) => string[],
 * }} deps Cloud wiring dependencies.
 * @returns {{ handle: unknown, handleReportForModeration: unknown }} Wired exports.
 */
export function runReportForModeration(startupAllowEffects, deps) {
  const { db } = deps;
  const moderationReportsCollection =
    /** @type {ModerationReportsCollection} */ (
      db.collection('moderationReports')
    );
  /** @type {ReturnType<typeof createHandleReportForModeration>} */
  const handleReportForModeration = async (permission, request, response) => {
    const started = performance.now();
    const observation = {
      status: /** @type {number|null} */ (null),
      lookupCompleted: false,
      writeCompleted: false,
      elapsedMs: 0,
    };
    const fundedWrite = deps.bindFundedReportWriter?.(
      db,
      request,
      deps.getEnvironmentVariables()
    );
    const handler = createReportForModerationHandler({
      addModerationReport: async (allowEffects, report) => {
        if (fundedWrite) await fundedWrite(allowEffects, report);
        else
          await deps.addModerationReport(
            allowEffects,
            moderationReportsCollection,
            report
          );
        observation.writeCompleted = true;
      },
      hasModerationReport: fundedWrite
        ? undefined
        : async (reporterIdentity, variant) => {
            const snapshot = await moderationReportsCollection
              .where('reporterIdentity', '==', reporterIdentity)
              .where('variant', '==', variant)
              .limit(1)
              .get();

            observation.lookupCompleted = true;
            return !snapshot.empty;
          },
      getServerTimestamp: deps.FieldValue.serverTimestamp,
    });
    const handle = createHandleReportForModeration(
      handler,
      (allowEffects, res, status, body) => {
        deps.sendResponse(allowEffects, res, status, body);
        observation.status = status;
      }
    );
    try {
      await handle(permission, request, response);
    } finally {
      observation.elapsedMs = Math.ceil(performance.now() - started);
      deps.observeReport?.(observation);
    }
  };

  const environmentVariables = deps.getEnvironmentVariables();
  const allowedOrigins = deps.getAllowedOrigins(environmentVariables);
  const corsOptions = createCorsOptions({ allowedOrigins, methods: ['POST'] });

  const endpoint = deps.registerHttpEndpoint(startupAllowEffects, {
    express: deps.express,
    middleware: [deps.cors(corsOptions), deps.express.json()],
    route: {
      method: 'all',
      path: '/',
      handler: deps.createHttpBoundary(handleReportForModeration),
    },
    functions: deps.functions,
  });

  return { handle: endpoint.handle, handleReportForModeration };
}

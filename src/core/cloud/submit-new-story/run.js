// Stryker disable all -- this module is the fixed submit endpoint wiring and
// debug-observability protocol boundary, covered by the focused run suite.
import {
  createCorsOptions,
  createCorsErrorHandler,
  createHandleSubmitNewStory,
  createSubmitNewStoryResponder,
} from './submit-new-story-core.js';
import {
  getAuthorizationHeader,
  readHeaderFromGetter,
} from '../submit-shared.js';
import { stringOrNull } from '../../commonCore.js';
/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {import('./submit-new-story-core.js').EffectResponder} EffectResponder */

/**
 * Set up and export the submit-new-story cloud function.
 * @param {AllowEffects} allowEffects Startup capability.
 * @param {{
 *   db: { collection: (name: string) => { doc: (id: string) => unknown } },
 *   auth: { verifyIdToken: (token: string) => Promise<unknown> },
 *   express: typeof import('../../../../src/cloud/submit-new-story/submit-new-story-gcf.js').express,
 *   cors: typeof import('../../../../src/cloud/submit-new-story/submit-new-story-gcf.js').cors,
 *   crypto: typeof import('../../../../src/cloud/submit-new-story/submit-new-story-gcf.js').crypto,
 *   FieldValue: typeof import('../../../../src/cloud/submit-new-story/submit-new-story-gcf.js').FieldValue,
 *   functions: typeof import('../../../../src/cloud/submit-new-story/submit-new-story-gcf.js').functions,
 *   getEnvironmentVariables: typeof import('../../../../src/cloud/submit-new-story/submit-new-story-gcf.js').getEnvironmentVariables,
 *   getAllowedOrigins: typeof import('../../../../src/cloud/submit-new-story/cors-config.js').getAllowedOrigins,
 *   hashUsageRequest?: (value: string) => string,
 *   saveSubmission: (allowEffects: AllowEffects, db: unknown, id: string, data: unknown) => Promise<void>,
 *   sendResponse: (allowEffects: AllowEffects, res: unknown, status: number, body: unknown) => unknown,
 *   logInfo: (allowEffects: AllowEffects, ...values: unknown[]) => void,
 *   logError: (allowEffects: AllowEffects, ...values: unknown[]) => void,
 *   forwardCorsError: (allowEffects: AllowEffects, next: (error?: unknown) => void, error: unknown) => unknown,
 *   bindCorsErrorBoundary: (handler: (allowEffects: AllowEffects, args: { error: unknown, req: object, res: any, next: (error?: unknown) => void }) => void) => unknown,
 *   createEndpoint: (allowEffects: AllowEffects, options: unknown) => { app: unknown, handle: unknown },
 * }} deps Dependencies for wiring the endpoint.
 * @param {(handler: (allowEffects: AllowEffects, req: any, res: any) => Promise<void>) => (req: any, res: any) => Promise<void>} bindHttpBoundary External per-request capability minting adapter.
 * @returns {{ submitNewStory: unknown, handleSubmitNewStory: (req: unknown, res: unknown) => Promise<void>, app: unknown }} Wired endpoint exports.
 */
export function runSubmitNewStory(allowEffects, deps, bindHttpBoundary) {
  const { db, auth } = deps;
  const environmentVariables = deps.getEnvironmentVariables();
  const allowedOrigins = deps.getAllowedOrigins(environmentVariables);
  const debugEnabled = isDebugSubmitNewStoryEnabled(environmentVariables);

  if (debugEnabled) {
    deps.logInfo(
      allowEffects,
      JSON.stringify({
        event: 'submit-new-story.debug.config',
        environment: environmentVariables.DENDRITE_ENVIRONMENT,
        playwrightOrigin: environmentVariables.PLAYWRIGHT_ORIGIN,
        allowedOrigins,
      })
    );
  }

  const corsOptions = createCorsOptions({ allowedOrigins });

  const submitNewStoryResponder = createSubmitNewStoryResponder({
    verifyIdToken: /** @type {any} */ (
      (/** @type {string} */ token) => auth.verifyIdToken(token)
    ),
    saveSubmission: async (
      /** @type {AllowEffects} */ allowEffects,
      /** @type {string} */ id,
      /** @type {unknown} */ data
    ) => {
      await deps.saveSubmission(allowEffects, db, id, data);
    },
    randomUUID: () => deps.crypto.randomUUID(),
    ...(deps.hashUsageRequest && { hashUsageRequest: deps.hashUsageRequest }),
    getServerTimestamp: () => deps.FieldValue.serverTimestamp(),
  });

  let debuggedSubmitNewStoryResponder = submitNewStoryResponder;
  if (debugEnabled) {
    debuggedSubmitNewStoryResponder = createDebugSubmitNewStoryResponder(
      submitNewStoryResponder,
      deps.logInfo,
      deps.logError
    );
  }

  const handleSubmitNewStory = bindHttpBoundary(
    createHandleSubmitNewStory(
      debuggedSubmitNewStoryResponder,
      deps.sendResponse
    )
  );

  const endpointOptions = /** @type {any} */ ({
    express: deps.express,
    middleware: [
      deps.cors(corsOptions),
      deps.bindCorsErrorBoundary(
        createCorsErrorHandler(undefined, {
          sendResponse: deps.sendResponse,
          forwardError: deps.forwardCorsError,
        })
      ),
      deps.express.json({ limit: '20kb' }),
      deps.express.urlencoded({ extended: false, limit: '20kb' }),
    ],
    route: { method: 'post', path: '/', handler: handleSubmitNewStory },
    functions: deps.functions,
  });
  const endpoint = /** @type {any} */ (
    deps.createEndpoint(allowEffects, endpointOptions)
  );

  return {
    submitNewStory: endpoint.handle,
    handleSubmitNewStory,
    app: endpoint.app,
  };
}

/**
 * Check whether submit-new-story debug logging is enabled.
 * @param {Record<string, unknown>} environmentVariables Environment variables.
 * @returns {boolean} True when temporary debug logging should be emitted.
 */
function isDebugSubmitNewStoryEnabled(environmentVariables) {
  return environmentVariables?.DENDRITE_DEBUG_SUBMIT_NEW_STORY === '1';
}

/**
 * Read a request header from either an Express getter or raw header bag.
 * @param {{ get?: (name: string) => string | null | undefined, headers?: Record<string, unknown> | null | undefined } | undefined} request Request-like value.
 * @param {string} headerName Header to read.
 * @returns {string | null} Header value when available.
 */
function readRequestHeader(request, headerName) {
  const headerFromGetter = readRequestHeaderFromGetter(request, headerName);
  if (headerFromGetter !== null) {
    return headerFromGetter;
  }

  return readRequestHeaderFromHeaders(request?.headers, headerName);
}

/**
 * Read a request header from an Express getter.
 * @param {{ get?: (name: string) => string | null | undefined } | undefined} request Request-like value.
 * @param {string} headerName Header to read.
 * @returns {string | null} Header value when available.
 */
function readRequestHeaderFromGetter(request, headerName) {
  const getter = request?.get;
  return readHeaderFromGetter(getter, headerName);
}

/**
 * Read a request header from a raw headers bag.
 * @param {Record<string, unknown> | null | undefined} headers Raw headers bag.
 * @param {string} headerName Header to read.
 * @returns {string | null} Header value when available.
 */
function readRequestHeaderFromHeaders(headers, headerName) {
  if (!headers || typeof headers !== 'object') {
    return null;
  }

  const currentHeaders = /** @type {Record<string, unknown>} */ (headers);
  const lowerHeaderName = headerName.toLowerCase();
  const candidates = [headerName, lowerHeaderName];

  return candidates.reduce(
    (value, candidate) =>
      value ?? readRequestHeaderCandidate(currentHeaders[candidate]),
    /** @type {string | null} */ (null)
  );
}

/**
 * Read a raw header value from a single candidate.
 * @param {unknown} raw Raw header value.
 * @returns {string | null} Normalized header value.
 */
function readRequestHeaderCandidate(raw) {
  let candidate = raw;
  if (Array.isArray(raw) && raw.length > 0) {
    [candidate] = raw;
  }
  return stringOrNull(candidate) || null;
}

/**
 * Serialize an error for debug logging.
 * @param {unknown} error Error-like value.
 * @returns {{ name?: string; message?: string; stack?: string; value?: string }} Serialized error details.
 */
function serializeError(error) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };
  }

  return {
    value: String(error),
  };
}

/**
 * Emit temporary debug logs around submit-new-story request handling.
 * @param {EffectResponder} responder Domain responder.
 * @param {(allowEffects: AllowEffects, ...values: unknown[]) => void} logInfo Permission-aware info logger.
 * @param {(allowEffects: AllowEffects, ...values: unknown[]) => void} logError Permission-aware error logger.
 * @returns {EffectResponder} Wrapped responder retaining explicit command permission.
 */
function createDebugSubmitNewStoryResponder(responder, logInfo, logError) {
  return async function debuggedSubmitNewStoryResponder(allowEffects, request) {
    const typedRequest =
      /** @type {{ method?: unknown, headers?: Record<string, unknown> | null | undefined, body?: Record<string, unknown> | null | undefined }} */ (
        request
      );
    const requestBody = getRequestSummary(typedRequest);

    logInfo(
      allowEffects,
      JSON.stringify({
        event: 'submit-new-story.debug.request',
        method: typedRequest?.method ?? null,
        origin: readRequestHeader(typedRequest, 'origin'),
        referer: readRequestHeader(typedRequest, 'referer'),
        contentType: readRequestHeader(typedRequest, 'content-type'),
        hasAuthorization: Boolean(getAuthorizationHeader(typedRequest)),
        bodyKeys: requestBody.bodyKeys,
      })
    );

    try {
      const result = await responder(allowEffects, request);
      logInfo(
        allowEffects,
        JSON.stringify({
          event: 'submit-new-story.debug.response',
          status: result.status,
          body: result.body,
        })
      );
      return result;
    } catch (error) {
      logError(
        allowEffects,
        JSON.stringify({
          event: 'submit-new-story.debug.error',
          error: serializeError(error),
        })
      );
      throw error;
    }
  };
}

/**
 * Summarize the incoming request body for debug logging.
 * @param {{ body?: Record<string, unknown> | null | undefined } | undefined} request Request-like value.
 * @returns {{ bodyKeys: string[] }} Stable summary for logs.
 */
function getRequestSummary(request) {
  const body = request?.body;
  if (!body || typeof body !== 'object') {
    return { bodyKeys: [] };
  }

  return { bodyKeys: Object.keys(body) };
}

// Stryker restore all

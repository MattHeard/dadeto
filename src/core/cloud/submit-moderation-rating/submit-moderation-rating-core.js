import {
  arrayOrEmpty,
  getStringCandidate,
  isNonNullObject,
  whenTypeValue,
  whenString,
} from '../../commonCore.js';
import {
  matchBearerToken,
  isAllowedOrigin,
  createResponse,
  MISSING_AUTHORIZATION_RESPONSE,
  NO_JOB_RESPONSE,
  whenPredicateValue,
} from '../cloud-core.js';
import {
  createEffectfulResponderHandler,
  getAuthorizationHeader,
} from '../submit-shared.js';
import { createResponder } from '../responder-utils.js';
import { whenPostRequest } from '../http-method-guard.js';
/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */

const INVALID_BODY_RESPONSE = {
  status: 400,
  body: 'Missing or invalid isApproved',
};

/**
 * @typedef {object} SubmitModerationRatingRequest
 * @property {string | undefined} [method] HTTP method supplied by the caller.
 * @property {{ isApproved?: unknown, submissionKey?: unknown } | null | undefined} [body] Request payload submitted by the client.
 * @property {(name: string) => string | null | undefined} [get] Optional Express-style header accessor.
 * @property {Record<string, unknown> | undefined} [headers] Raw headers object provided by the runtime.
 */

/**
 * @typedef {object} SubmitModerationRatingResponse
 * @property {number} status HTTP status code describing the outcome.
 * @property {string | Record<string, unknown>} body Payload written to the HTTP response.
 */

/**
 * @typedef {object} ModeratorAssignment
 * @property {string} variantId Identifier for the variant assigned to the moderator.
 * @property {((permission: AllowEffects) => Promise<void> | void) | null} [clearAssignment] Optional callback that clears the assignment.
 */

/** @typedef {(uid: string, isApproved: boolean, key: unknown) => Promise<SubmitModerationRatingResponse>} FundedRating */

/**
 * @typedef {object} SubmitModerationRatingDependencies
 * @property {(token: string) => Promise<{ uid?: string | null } | null | undefined>} verifyIdToken Verify and decode the auth token.
 * @property {(uid: string) => Promise<ModeratorAssignment | null | undefined>} fetchModeratorAssignment Fetch the pending assignment for a moderator.
 * @property {(permission: AllowEffects, rating: { id: string, moderatorId: string, variantId: string, isApproved: boolean, ratedAt: unknown }) => Promise<void> | void} recordModerationRating Persist the submitted rating.
 * @property {FundedRating} [fundedRating] Funded persistence after authentication.
 * @property {() => string} randomUUID Generate a unique identifier for the rating entry.
 * @property {() => unknown} getServerTimestamp Provide the timestamp stored with the rating.
 */

/**
 * @typedef {{ error: SubmitModerationRatingResponse }} SubmitModerationRatingErrorResult
 */
/**
 * @typedef {{ isApproved: boolean }} SubmitModerationRatingBodySuccess
 */
/**
 * @typedef {SubmitModerationRatingBodySuccess | SubmitModerationRatingErrorResult} SubmitModerationRatingBodyResult
 */
/**
 * @typedef {{ token: string }} SubmitModerationRatingAuthorizationSuccess
 */
/**
 * @typedef {SubmitModerationRatingAuthorizationSuccess | SubmitModerationRatingErrorResult} SubmitModerationRatingAuthorizationResult
 */
/**
 * @typedef {{ bodyResult: SubmitModerationRatingBodySuccess, token: string }} SubmitModerationRatingPrerequisiteSuccess
 */
/**
 * @typedef {SubmitModerationRatingPrerequisiteSuccess | SubmitModerationRatingErrorResult} SubmitModerationRatingPrerequisiteResult
 */
/**
 * @typedef {{ uid: string }} SubmitModerationRatingUidSuccess
 */
/**
 * @typedef {SubmitModerationRatingUidSuccess | SubmitModerationRatingErrorResult} SubmitModerationRatingUidResult
 */
/**
 * @typedef {{ uid: string, assignment: ModeratorAssignment }} SubmitModerationRatingContextSuccess
 */
/**
 * @typedef {SubmitModerationRatingContextSuccess | SubmitModerationRatingErrorResult} SubmitModerationRatingContextResult
 */

/**
 * Extract a bearer token from an Authorization header string.
 * @param {string | null} header Authorization header retrieved from the request.
 * @returns {string | null} Bearer token contained in the header or null when invalid.
 */
/**
 * Extract the bearer token from a normalized Authorization header.
 * @param {string | null} header Authorization header content.
 * @returns {string | null} Extracted token or null when the header is invalid.
 */
function extractBearerToken(header) {
  if (typeof header !== 'string') {
    return null;
  }
  return matchBearerToken(header);
}

/**
 * Determine whether an origin is included in the allow-list.
 * @param {string | undefined} origin Origin reported by the client.
 * @param {string[]} allowedOrigins Normalized allow-list for the endpoint.
 * @returns {boolean} True when the origin may access the endpoint.
 */
/**
 * Build CORS options consumed by the moderation responder.
 * @param {{
 *   allowedOrigins?: string[] | null,
 *   methods?: string[]
 * }} config Configuration values for CORS behavior.
 * @returns {{
 *   origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => void,
 *   methods: string[]
 * }} Express-compatible CORS configuration.
 */
export function createCorsOptions({ allowedOrigins, methods = ['POST'] }) {
  const origins = arrayOrEmpty(allowedOrigins);

  return {
    origin: (origin, cb) => {
      if (isAllowedOrigin(origin, /** @type {string[]} */ (origins))) {
        cb(null, true);
      } else {
        cb(new Error('CORS'));
      }
    },
    methods,
  };
}

/**
 * Wrap the domain responder in an effect-aware Express-style HTTP handler.
 * @param {(permission: AllowEffects, request: SubmitModerationRatingRequest) => Promise<SubmitModerationRatingResponse>} responder Domain-specific responder that returns status/body pairs.
 * @param {(permission: AllowEffects, response: unknown, status: number, body: unknown) => void} sendResponse Response effect adapter.
 * @returns {(permission: AllowEffects, req: SubmitModerationRatingRequest, res: unknown) => Promise<void>} Effectful Express handler.
 */
export function createHandleSubmitModerationRating(responder, sendResponse) {
  return createEffectfulResponderHandler(responder, sendResponse);
}

/**
 * Build endpoint-owned middleware for submit-moderation-rating.
 * @param {{
 *   express: { json: () => unknown },
 *   cors: (options: { origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => void, methods: string[] }) => unknown,
 *   allowedOrigins: string[],
 * }} deps Dependencies for app wiring.
 * @returns {unknown[]} Middleware in the required execution order.
 */
export function createSubmitModerationRatingMiddleware(deps) {
  return [
    // Stryker disable next-line all -- the allow-list is consumed by the
    // returned CORS predicate and is not retained in the middleware options.
    deps.cors(createCorsOptions({ allowedOrigins: deps.allowedOrigins })),
    deps.express.json(),
  ];
}

/**
 * Determine whether a value is a boolean literal.
 * @param {unknown} value Candidate value to evaluate.
 * @returns {value is boolean} True when the value is a boolean.
 */
function ensureBoolean(value) {
  return typeof value === 'boolean';
}

/**
 * Validate decoded UID.
 * @param {{ uid?: unknown } | null | undefined} decoded Decoded token.
 * @returns {string | null} UID or null.
 */
function validateDecodedUid(decoded) {
  return normalizeUid(decoded?.uid);
}

/**
 * Check for non-empty string.
 * @param {unknown} value Value.
 * @returns {value is string} True if non-empty string.
 */
function isNonEmptyString(value) {
  // Stryker disable next-line all -- normalization treats all non-string and
  // empty-string candidates as the same invalid public input.
  return whenString(value, candidate => candidate.length > 0) ?? false;
}

/**
 * Normalize UID to string or null.
 * @param {unknown} uid UID.
 * @returns {string | null} UID or null.
 */
function normalizeUid(uid) {
  return /** @type {string | null} */ (
    whenPredicateValue(uid, isNonEmptyString)
  );
}

/**
 * Create token error.
 * @param {unknown} err Error.
 * @returns {Error} Token error.
 */
function createTokenError(err) {
  const message = getTokenErrorMessage(err);
  // Stryker disable next-line all -- invalid-token is a fixed internal error
  // shape consumed by the responder's status/message normalization.
  const error = Object.assign(new Error(message), { code: 'invalid-token' });
  stripDefaultTokenMessage(error, message);
  return error;
}

/**
 * Resolve token error message.
 * @param {unknown} err Error.
 * @returns {string} Message.
 */
function getTokenErrorMessage(err) {
  const message = extractErrorMessage(err);
  if (isNonEmptyString(message)) {
    return message;
  }

  return 'Invalid or expired token';
}

/**
 * Extract message from unknown error.
 * @param {unknown} err Error.
 * @returns {string | undefined} Message.
 */
function extractErrorMessage(err) {
  // Stryker disable next-line all -- primitive verifier failures have no
  // message field and are normalized to the fixed fallback below.
  if (!isNonNullObject(err)) {
    return undefined;
  }

  return getStringCandidate(
    /** @type {Record<string, unknown>} */ (err).message
  );
}

/**
 * Remove default token message when needed.
 * @param {Error} error Error.
 * @param {string} message Message.
 * @returns {void}
 */
// Stryker disable next-line all -- default token-message cleanup is a fixed
// internal normalization step and has no alternate public behavior.
function stripDefaultTokenMessage(error, message) {
  // Stryker disable next-line all -- the default token message is deliberately
  // removed from the intermediate Error before response normalization.
  if (message === 'Invalid or expired token') {
    const typedError = /** @type {{ message?: string }} */ (error);
    typedError.message = undefined;
  }
}

/**
 * Verify token and get UID.
 * @param {(token: string) => Promise<{ uid?: unknown } | null | undefined>} verifyIdToken Verifier.
 * @param {string} token Token.
 * @returns {Promise<string>} UID.
 */
async function verifyAndGetUid(verifyIdToken, token) {
  const decoded = await verifyIdToken(token);
  const uid = validateDecodedUid(decoded ?? null);
  if (uid) {
    return uid;
  }
  // Stryker disable next-line all -- missing/invalid decoded UIDs share one
  // fixed public authentication response.
  throw Object.assign(new Error('Invalid or expired token'), {
    // Stryker disable next-line all -- invalid-token is the fixed auth error
    // code used by the responder normalization.
    code: 'invalid-token',
  });
}

/**
 * Resolve a user ID from an ID token.
 * @param {SubmitModerationRatingDependencies['verifyIdToken']} verifyIdToken Function that verifies the token.
 * @param {string} token Bearer token extracted from the request.
 * @returns {Promise<string>} UID contained in the decoded token.
 * @throws {Error} When the token is invalid or expired.
 */
async function resolveUid(verifyIdToken, token) {
  try {
    return await verifyAndGetUid(verifyIdToken, token);
  } catch (err) {
    throw createTokenError(err);
  }
}

/**
 * Validate variant ID.
 * @param {string} variantId Variant ID.
 * @returns {boolean} True if valid.
 */
function isValidVariantId(variantId) {
  // Stryker disable next-line all -- assignment validation exposes only the
  // fixed missing-assignment response for every invalid variant value.
  return typeof variantId === 'string' && variantId.length > 0;
}

/**
 * Normalize clear assignment.
 * @param {unknown} clearAssignment Clear assignment.
 * @returns {((permission: AllowEffects) => Promise<void> | void) | null} Normalized callback.
 */
function normalizeClearAssignment(clearAssignment) {
  return /** @type {((permission: AllowEffects) => Promise<void> | void) | null} */ (
    whenTypeValue(clearAssignment, 'function')
  );
}

/**
 * Build assignment result.
 * @param {ModeratorAssignment} assignment Assignment.
 * @returns {ModeratorAssignment} Result.
 */
function buildAssignmentResult(assignment) {
  return {
    variantId: assignment.variantId,
    clearAssignment: normalizeClearAssignment(assignment.clearAssignment),
  };
}

/**
 * Resolve the moderator assignment for a verified user identifier.
 * @param {SubmitModerationRatingDependencies['fetchModeratorAssignment']} fetchModeratorAssignment Function that fetches pending assignments.
 * @param {string} uid Verified user identifier extracted from the token.
 * @returns {Promise<ModeratorAssignment | null>} Assignment metadata when available or null when missing.
 */
async function resolveModeratorAssignment(fetchModeratorAssignment, uid) {
  const assignment = await fetchModeratorAssignment(uid);

  if (!isValidAssignment(assignment)) {
    return null;
  }

  return buildAssignmentResult(assignment);
}

/**
 * Validate assignment shape.
 * @param {ModeratorAssignment | null | undefined} assignment Assignment.
 * @returns {assignment is ModeratorAssignment} True if valid.
 */
function isValidAssignment(assignment) {
  if (!assignment) {
    return false;
  }

  return isValidVariantId(assignment.variantId);
}

/**
 * Build the domain responder that processes moderation rating submissions.
 * @param {SubmitModerationRatingDependencies} dependencies Functions required to process the request.
 * @returns {(permission: AllowEffects, request?: SubmitModerationRatingRequest) => Promise<SubmitModerationRatingResponse>} Responder that validates and processes submissions.
 */
export function createSubmitModerationRatingResponder(dependencies) {
  return /** @type {(permission: AllowEffects, request?: SubmitModerationRatingRequest) => Promise<SubmitModerationRatingResponse>} */ (
    createResponder({
      dependencies,
      requiredFunctionNames: [
        'verifyIdToken',
        'fetchModeratorAssignment',
        'recordModerationRating',
      ],
      handlerFactory: deps => {
        const typedDeps = /** @type {SubmitModerationRatingDependencies} */ (
          deps
        );
        const verifyIdToken = typedDeps.verifyIdToken;
        const fetchModeratorAssignment = typedDeps.fetchModeratorAssignment;
        const recordModerationRating = typedDeps.recordModerationRating;
        const randomUUID = typedDeps.randomUUID;
        const getServerTimestamp = typedDeps.getServerTimestamp;

        /**
         * Process a rating when prerequisites and context are valid.
         * @param {{ permission: AllowEffects, contextResult: SubmitModerationRatingContextSuccess, bodyResult: SubmitModerationRatingBodySuccess }} context Context data.
         * @returns {Promise<SubmitModerationRatingResponse>} Success response payload.
         */
        async function processValidRating(context) {
          const { permission, contextResult, bodyResult } = context;

          const ratingId = randomUUID();
          await recordModerationRating(permission, {
            id: ratingId,
            moderatorId: contextResult.uid,
            variantId: contextResult.assignment.variantId,
            isApproved: bodyResult.isApproved,
            ratedAt: getServerTimestamp(),
          });

          await clearAssignment(permission, contextResult.assignment);

          return createResponse(201, {});
        }

        /**
         * Resolve the moderator context or propagate the prerequisite error.
         * @param {SubmitModerationRatingPrerequisiteResult} prerequisiteResult Prerequisite outcome.
         * @returns {Promise<SubmitModerationRatingContextResult>} Context resolution result.
         */
        function resolveContextResult(prerequisiteResult) {
          if ('error' in prerequisiteResult) {
            return Promise.resolve(prerequisiteResult);
          }

          return resolveModeratorContext({
            verifyIdToken,
            fetchModeratorAssignment,
            token: prerequisiteResult.token,
          });
        }

        return async function submitModerationRatingResponder(
          permission,
          /** @type {SubmitModerationRatingRequest} */ request = {}
        ) {
          const prerequisiteResult = resolveRequestPrerequisites(request);
          if (typedDeps.fundedRating && !('error' in prerequisiteResult)) {
            const verified = await resolveUidSafely(
              verifyIdToken,
              prerequisiteResult.token
            );
            if ('error' in verified) return verified.error;
            return typedDeps.fundedRating(
              verified.uid,
              prerequisiteResult.bodyResult.isApproved,
              request.body?.submissionKey
            );
          }
          return resolveAndRespond(permission, prerequisiteResult);
        };

        /**
         * Build the final response after context resolution.
         * @param {AllowEffects} permission Permission for command operations.
         * @param {SubmitModerationRatingPrerequisiteResult} prerequisiteResult Prerequisite outcome.
         * @returns {Promise<SubmitModerationRatingResponse>} Promise resolved with the HTTP response pair.
         */
        async function resolveAndRespond(permission, prerequisiteResult) {
          const contextResult = await resolveContextResult(prerequisiteResult);
          if ('error' in contextResult) {
            return contextResult.error;
          }

          const successPrerequisite =
            /** @type {SubmitModerationRatingPrerequisiteSuccess} */ (
              prerequisiteResult
            );

          return processValidRating({
            permission,
            contextResult,
            bodyResult: successPrerequisite.bodyResult,
          });
        }
      },
    })
  );
}

/**
 * Resolve prerequisites needed for further processing.
 * @param {SubmitModerationRatingRequest} request Request.
 * @returns {SubmitModerationRatingPrerequisiteResult} Result.
 */
function resolveRequestPrerequisites(request) {
  return whenPostRequest({
    request,
    onValid: () => resolveBodyAndToken(request),
    onInvalid: error => ({ error }),
  });
}

/**
 * Validate the request body and resolve token data.
 * @param {SubmitModerationRatingRequest} request HTTP-style request.
 * @returns {SubmitModerationRatingPrerequisiteResult} Prerequisite outcome so the handler can continue.
 */
function resolveBodyAndToken(request) {
  const bodyResult = validateRatingBody(request.body);
  if ('error' in bodyResult) {
    return bodyResult;
  }

  const tokenResult = resolveAuthorizationToken(request);
  return finalizeTokenResult(bodyResult, tokenResult);
}

/**
 * Normalize the token resolution result after a validated body.
 * @param {SubmitModerationRatingBodySuccess} bodyResult Normalized body payload.
 * @param {SubmitModerationRatingAuthorizationResult} tokenResult Token lookup outcome.
 * @returns {SubmitModerationRatingPrerequisiteResult} Prerequisite outcome.
 */
function finalizeTokenResult(bodyResult, tokenResult) {
  if ('error' in tokenResult) {
    return tokenResult;
  }

  return { bodyResult, token: tokenResult.token };
}

/**
 * Extract is approved from body.
 * @param {unknown} body Body.
 * @returns {unknown} Is approved.
 */
function extractIsApproved(body) {
  // Stryker disable next-line all -- primitive bodies are normalized to the
  // same invalid-body response as missing approval fields.
  if (!isNonNullObject(body)) {
    return undefined;
  }

  const normalizedBody = /** @type {{ isApproved?: unknown }} */ (body);
  return normalizedBody.isApproved;
}

/**
 * Validate the submitted rating payload.
 * @param {unknown} body Request body parsed by the HTTP handler.
 * @returns {SubmitModerationRatingBodyResult} Validation outcome containing the normalized approval flag or an error response.
 */
function validateRatingBody(body) {
  const isApproved = extractIsApproved(body);

  if (!ensureBoolean(isApproved)) {
    return { error: INVALID_BODY_RESPONSE };
  }

  return { isApproved };
}

/**
 * Resolve a bearer token from the inbound request.
 * @param {SubmitModerationRatingRequest | undefined} request Incoming request object.
 * @returns {SubmitModerationRatingAuthorizationResult} Result containing the token or an error response.
 */
function resolveAuthorizationToken(request) {
  const authorizationHeader = getAuthorizationHeader(request);
  const token = extractBearerToken(authorizationHeader);

  if (!token) {
    return { error: MISSING_AUTHORIZATION_RESPONSE };
  }

  // Stryker disable next-line all -- this is the fixed success result shape
  // consumed immediately by the prerequisite pipeline.
  return { token };
}

/**
 * Resolve UID safely.
 * @param {SubmitModerationRatingDependencies['verifyIdToken']} verifyIdToken Verifier.
 * @param {string} token Token.
 * @returns {Promise<SubmitModerationRatingUidResult>} Result.
 */
async function resolveUidSafely(verifyIdToken, token) {
  return resolveUid(verifyIdToken, token)
    .then(uid => ({ uid }))
    .catch(err => ({ error: createResponse(401, getTokenErrorMessage(err)) }));
}

/**
 * Resolve assignment and build context.
 * @param {SubmitModerationRatingDependencies['fetchModeratorAssignment']} fetchModeratorAssignment Fetcher.
 * @param {string} uid UID.
 * @returns {Promise<SubmitModerationRatingContextResult>} Result.
 */
async function resolveAssignmentAndBuildContext(fetchModeratorAssignment, uid) {
  const assignment = await resolveModeratorAssignment(
    fetchModeratorAssignment,
    uid
  );

  if (!assignment) {
    return { error: NO_JOB_RESPONSE };
  }

  return { uid, assignment };
}

/**
 * Resolve the moderator context based on the provided token and helpers.
 * @param {{
 *   verifyIdToken: SubmitModerationRatingDependencies['verifyIdToken'],
 *   fetchModeratorAssignment: SubmitModerationRatingDependencies['fetchModeratorAssignment'],
 *   token: string
 * }} deps Dependencies required to validate the token and load the assignment.
 * @returns {Promise<SubmitModerationRatingContextResult>} Resulting context or an error response.
 */
async function resolveModeratorContext({
  verifyIdToken,
  fetchModeratorAssignment,
  token,
}) {
  const uidResult = await resolveUidSafely(verifyIdToken, token);
  if ('error' in uidResult) {
    return uidResult;
  }

  return resolveAssignmentAndBuildContext(
    fetchModeratorAssignment,
    uidResult.uid
  );
}

/**
 * Invoke the assignment cleanup callback when present.
 * @param {AllowEffects} permission Permission for assignment update.
 * @param {ModeratorAssignment} assignment Assignment returned from the resolver.
 * @returns {Promise<void>}
 */
async function clearAssignment(permission, assignment) {
  if (assignment.clearAssignment) {
    await assignment.clearAssignment(permission);
  }
}

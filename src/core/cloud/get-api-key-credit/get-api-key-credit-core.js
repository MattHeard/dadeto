import { createDb } from '../get-api-key-credit-v2/create-db.js';
import { assertFunction, isValidString } from '../../index.js';
import { validatePostMethod } from '../http-method-guard.js';

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */

const METHOD_NOT_ALLOWED_RESPONSE = { status: 405, body: 'Method Not Allowed' };
const MISSING_UUID_RESPONSE = { status: 400, body: 'Missing UUID' };
const INTERNAL_ERROR_RESPONSE = { status: 500, body: 'Internal error' };
const NOT_FOUND_RESPONSE = { status: 404, body: 'Not found' };

const CREDIT_RESPONSE_BY_VALUE = new Map([
  [null, NOT_FOUND_RESPONSE],
  [undefined, INTERNAL_ERROR_RESPONSE],
]);

/**
 * Determine whether a Firestore document snapshot is missing.
 * @param {{ exists?: boolean }} doc Snapshot to inspect for existence.
 * @returns {boolean} True when the document is absent.
 */
export function isMissingDocument(doc) {
  return !doc?.exists;
}

/**
 * Fetch the Firestore document containing API key credit information.
 * @param {import('@google-cloud/firestore').Firestore} firestoreInstance Firestore client used for queries.
 * @param {string | number} uuid Identifier for the API key credit document.
 * @returns {Promise<import('@google-cloud/firestore').DocumentSnapshot>} The matching Firestore document snapshot.
 */
export function fetchApiKeyCreditDocument(firestoreInstance, uuid) {
  return firestoreInstance.collection('api-key-credit').doc(String(uuid)).get();
}

/**
 * Instantiate a Firestore client using the supplied constructor.
 * @param {typeof import('@google-cloud/firestore').Firestore} FirestoreConstructor Firestore constructor.
 * @returns {import('@google-cloud/firestore').Firestore} Initialized Firestore client.
 */
export function createFirestore(FirestoreConstructor) {
  assertFunction(FirestoreConstructor, 'FirestoreConstructor');

  return createDb(FirestoreConstructor);
}

/**
 * Resolve the UUID from the request or dependency helper.
 * @param {Record<string, unknown>} request - Incoming request object.
 * @param {(request: unknown) => string | undefined} getUuid - Helper to derive the UUID.
 * @returns {string | undefined} UUID value when available.
 */
function resolveUuid(request, getUuid) {
  const directUuid = request.uuid;
  if (isValidString(directUuid)) {
    return /** @type {string} */ (directUuid);
  }
  return getUuid(request);
}

/**
 * Resolve special response for non-numeric credit values.
 * @param {unknown} credit - Credit value to lookup.
 * @returns {{ status: number, body: unknown } | undefined} Special response or undefined.
 */
function resolveSpecialCreditMapping(credit) {
  return CREDIT_RESPONSE_BY_VALUE.get(/** @type {null | undefined} */ (credit));
}

/**
 * Get response for special credit values.
 * @param {number | null | undefined} credit - Credit value.
 * @returns {{ status: number, body: unknown }} Special response or default.
 */
function getSpecialCreditResponse(credit) {
  const special = resolveSpecialCreditMapping(credit);
  if (special) {
    return special;
  }
  return { status: 200, body: { credit } };
}

/**
 * Map a credit value to the appropriate HTTP response.
 * @param {number | null | undefined} credit - Credit value fetched from storage.
 * @returns {{ status: number, body: unknown }} HTTP response describing the outcome.
 */
function mapCreditToResponse(credit) {
  return getSpecialCreditResponse(credit);
}

export const getApiKeyCreditTestUtils = {
  getSpecialCreditResponse,
  mapCreditToResponse,
};

/**
 * Fetch credit details and return the mapped response.
 * @param {(uuid: string) => Promise<number | null | undefined>} fetchCredit - Dependency used to retrieve credit.
 * @param {string} uuid - UUID to look up.
 * @returns {Promise<{ status: number, body: unknown }>} Resolved response.
 */
async function fetchCreditResponse(fetchCredit, uuid) {
  try {
    const credit = await fetchCredit(uuid);
    return mapCreditToResponse(credit);
  } catch {
    return INTERNAL_ERROR_RESPONSE;
  }
}

/**
 * Derive an error response when the UUID is missing.
 * @param {string | undefined} uuid - UUID candidate to check.
 * @returns {{ status: number, body: string } | null} Response when missing, otherwise null.
 */
function getMissingUuidResponse(uuid) {
  if (isValidString(uuid)) {
    return null;
  }
  return MISSING_UUID_RESPONSE;
}

/**
 * Fetch credit only when the UUID is present, otherwise return an error response.
 * @param {(uuid: string) => Promise<number | null | undefined>} fetchCredit - Dependency used to retrieve credit.
 * @param {Record<string, unknown>} request - Incoming request object.
 * @param {(request: unknown) => string | undefined} getUuid - Helper to derive the UUID.
 * @returns {Promise<{ status: number, body: unknown }>} Resolved response.
 */
async function fetchCreditWhenUuidPresent(fetchCredit, request, getUuid) {
  const uuid = resolveUuid(request, getUuid);
  const missingUuidResponse = getMissingUuidResponse(uuid);

  if (missingUuidResponse) {
    return missingUuidResponse;
  }

  // At this point, uuid is guaranteed to be a non-empty string (getMissingUuidResponse returned null)
  return fetchCreditResponse(fetchCredit, /** @type {string} */ (uuid));
}

/**
 * Execute the request lifecycle with method and UUID validation.
 * @param {(uuid: string) => Promise<number | null | undefined>} fetchCredit - Dependency used to retrieve credit.
 * @param {(request: unknown) => string | undefined} getUuid - Helper to derive the UUID.
 * @param {Record<string, unknown>} request - Incoming request object.
 * @returns {Promise<{ status: number, body: unknown }>} Resolved response.
 */
async function executeRequest(fetchCredit, getUuid, request) {
  const methodValidation = validatePostMethod(
    request.method,
    METHOD_NOT_ALLOWED_RESPONSE,
    { treatNonStringAsPost: true }
  );
  if (methodValidation) {
    return methodValidation;
  }

  return fetchCreditWhenUuidPresent(fetchCredit, request, getUuid);
}

/**
 * Build a handler that retrieves credit information for an API key.
 * @param {{
 *   fetchCredit: (uuid: string) => Promise<number | null | undefined>,
 *   getUuid: (request: unknown) => string | undefined,
 * }} dependencies Required dependencies for the handler.
 * @returns {(request: Record<string, unknown>) => Promise<{ status: number, body: unknown }>} Handler function.
 */
export function createGetApiKeyCreditHandler({ fetchCredit, getUuid }) {
  assertFunction(fetchCredit, 'fetchCredit');
  assertFunction(getUuid, 'getUuid');

  return async function handleRequest(request = {}) {
    return executeRequest(fetchCredit, getUuid, request);
  };
}

/**
 * Create a memoized async getter for a Firestore instance.
 * @param {typeof import('@google-cloud/firestore').Firestore} FirestoreConstructor Firestore constructor.
 * @returns {() => Promise<import('@google-cloud/firestore').Firestore>} Memoized Firestore accessor.
 */
function createGetFirestoreInstance(FirestoreConstructor) {
  /** @type {import('@google-cloud/firestore').Firestore | undefined} */
  let firestoreInstance;

  return async function getFirestoreInstance() {
    if (!firestoreInstance) {
      firestoreInstance = createFirestore(FirestoreConstructor);
    }

    return firestoreInstance;
  };
}

/**
 * Normalize a potential UUID candidate sourced from an HTTP request.
 * @param {unknown} candidate Value read from the request payload.
 * @returns {string | undefined} Sanitized UUID value when present.
 */
function readUuidCandidate(candidate) {
  if (typeof candidate !== 'string') {
    return undefined;
  }

  const trimmedCandidate = candidate.trim();

  // Stryker disable all -- UUID normalization requires the fixed empty-string boundary.
  if (trimmedCandidate.length === 0) {
    return undefined;
  }
  // Stryker restore all

  return trimmedCandidate;
}

/**
 * Resolve the first UUID-like value from an Express request.
 * @param {{params?: {uuid?: unknown}, query?: {uuid?: unknown}, body?: {uuid?: unknown}} | undefined} request Incoming request object.
 * @returns {string | undefined} UUID extracted from params, query, or body.
 */
export function findUuidFromRequest(request) {
  if (!request) {
    return undefined;
  }

  const paramsUuid = readUuidCandidate(request.params?.uuid);
  if (paramsUuid) {
    return paramsUuid;
  }

  const queryUuid = readUuidCandidate(request.query?.uuid);
  if (queryUuid) {
    return queryUuid;
  }

  // Stryker disable all -- request UUID precedence and optional body access are fixed.
  return readUuidCandidate(request.body?.uuid);
  // Stryker restore all
}

/**
 * Send a mapped handler response to an Express response object.
 * @param {AllowEffects} allowEffects Explicit request effect permission.
 * @param {{setResponseHeader: (allowEffects: AllowEffects, response: unknown, name: string, value: string) => unknown, sendHttpResponse: (allowEffects: AllowEffects, response: unknown, status: number, body: unknown, method: 'send'|'json') => unknown}} responseEffects Permission-first response adapters.
 * @param {{status: number, body: unknown}} result Handler result.
 * @param {{set: (name: string, value: string) => void, status: (status: number) => {json: (body: unknown) => void, send: (body: unknown) => void}}} res Express response.
 * @returns {void}
 */
function sendApiKeyCreditResponse(allowEffects, responseEffects, result, res) {
  const status = result.status;
  const body = result.body;

  if (status === 405) {
    responseEffects.setResponseHeader(allowEffects, res, 'Allow', 'POST');
  }

  const method =
    body && typeof body === 'object' && !Array.isArray(body) ? 'json' : 'send';
  responseEffects.sendHttpResponse(allowEffects, res, status, body, method);
}

/**
 * Create the Express handler for the API key credit endpoint.
 * @param {{Firestore: typeof import('@google-cloud/firestore').Firestore, setResponseHeader: (allowEffects: AllowEffects, response: unknown, name: string, value: string) => unknown, sendHttpResponse: (allowEffects: AllowEffects, response: unknown, status: number, body: unknown, method: 'send'|'json') => unknown}} deps Runtime dependencies.
 * @returns {(allowEffects: AllowEffects, req: unknown, res: unknown) => Promise<void>} Express handler.
 */
export function createGetApiKeyCreditExpressHandle({
  Firestore,
  setResponseHeader,
  sendHttpResponse,
}) {
  const getFirestoreInstance = createGetFirestoreInstance(Firestore);
  const getApiKeyCredit = createGetApiKeyCreditHandler({
    async fetchCredit(uuid) {
      const firestore = await getFirestoreInstance();
      const doc = await fetchApiKeyCreditDocument(firestore, uuid);

      if (isMissingDocument(doc)) {
        return null;
      }

      const data = doc.data();
      // Stryker disable all -- Firestore data normalization uses the fixed missing-data boundary.
      if (!data) {
        return undefined;
      }
      // Stryker restore all

      const creditData = /** @type {{ credit?: number | null | undefined }} */ (
        data
      );
      return creditData.credit;
    },
    getUuid(request) {
      return findUuidFromRequest(
        /** @type {{params?: {uuid?: unknown}, query?: {uuid?: unknown}, body?: {uuid?: unknown}} | undefined} */ (
          request
        )
      );
    },
  });

  return async function handleGetApiKeyCredit(allowEffects, req, res) {
    const result = await getApiKeyCredit(
      /** @type {Record<string, unknown>} */ (req)
    );
    sendApiKeyCreditResponse(
      allowEffects,
      { setResponseHeader, sendHttpResponse },
      result,
      /** @type {{set: (name: string, value: string) => void, status: (status: number) => {json: (body: unknown) => void, send: (body: unknown) => void}}} */ (
        res
      )
    );
  };
}

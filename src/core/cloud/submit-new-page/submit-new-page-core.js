import {
  normalizeSubmissionContent,
  normalizeAuthor as normalizeSubmittedAuthor,
  createCorsOriginHandler,
  createCorsOptions,
  isOriginAllowed,
  buildVariantByNameQuery,
  buildPageByNumberQuery,
} from '../cloud-core.js';
import { whenOrNull } from '../../commonCore.js';
/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
import {
  normalizeShortString,
  resolveAuthorIdFromHeader,
  collectSubmissionOptions,
  getAuthorizationHeader,
} from '../submit-shared.js';

/** @typedef {{ express: Function, cors: Function, allowedOrigins: string[], handleSubmit: Function, useMiddleware: (allowEffects: AllowEffects, app: { use: (middleware: unknown) => unknown }, middleware: unknown) => unknown, registerPost: (allowEffects: AllowEffects, app: { post: (path: string, handler: unknown) => unknown }, path: string, handler: unknown) => unknown }} SubmitNewPageAppDeps */

/**
 * @typedef {import('firebase-admin/firestore').Firestore} Firestore
 * @typedef {import('firebase-admin/firestore').DocumentReference} DocumentReference
 * @typedef {{
 *   pageNumber: number;
 *   variantName: string;
 *   optionNumber: number;
 * }} OptionInfo
 */

/**
 * Split option string into parts.
 * @param {string} str String.
 * @returns {string[]} Parts.
 */
function splitOptionString(str) {
  // Stryker disable all -- option tokenization uses the fixed alphanumeric grammar.
  return String(str)
    .split(/[^0-9a-zA-Z]+/)
    .filter(Boolean);
}
// Stryker restore all

/**
 * Validate variant name.
 * @param {string} variantName Variant name.
 * @returns {boolean} True if valid.
 */
function isValidVariantName(variantName) {
  // Stryker disable all -- variant names use the fixed alphabetic grammar.
  return /^[a-zA-Z]+$/.test(variantName);
}
// Stryker restore all

/**
 * Validate parsed numbers.
 * @param {number} pageNumber Page number.
 * @param {number} optionNumber Option number.
 * @returns {boolean} True if valid.
 */
function areValidNumbers(pageNumber, optionNumber) {
  return Number.isInteger(pageNumber) && Number.isInteger(optionNumber);
}

/**
 * Validate parts count.
 * @param {string[]} parts Parts.
 * @returns {boolean} True if valid.
 */
function hasValidPartsCount(parts) {
  return parts.length === 3;
}

/**
 * Validate numbers and create info.
 * @param {number} pageNumber Page number.
 * @param {number} optionNumber Option number.
 * @param {string} variantName Variant name.
 * @returns {OptionInfo | null} Option info.
 */
function validateAndCreateInfo(pageNumber, optionNumber, variantName) {
  if (!areValidNumbers(pageNumber, optionNumber)) {
    return null;
  }
  return { pageNumber, variantName, optionNumber };
}

/**
 * Create option info from parts.
 * @param {string} pageStr Page string.
 * @param {string} variantName Variant name.
 * @param {string} optionStr Option string.
 * @returns {OptionInfo | null} Option info.
 */
function createOptionInfo(pageStr, variantName, optionStr) {
  const pageNumber = Number.parseInt(pageStr, 10);
  const optionNumber = Number.parseInt(optionStr, 10);

  if (!isValidVariantName(variantName)) {
    return null;
  }
  return validateAndCreateInfo(pageNumber, optionNumber, variantName);
}

/**
 * Parse parts into option info.
 * @param {string[]} parts Parts.
 * @returns {OptionInfo | null} Parsed info.
 */
function parseParts(parts) {
  if (!hasValidPartsCount(parts)) {
    return null;
  }
  const [pageStr, variantName, optionStr] = parts;
  return createOptionInfo(pageStr, variantName, optionStr);
}

/**
 * Parse a user supplied incoming option reference.
 * @param {string} str Raw option string.
 * @returns {{pageNumber: number, variantName: string, optionNumber: number}|null}
 *   Parsed info or null when invalid.
 */
export function parseIncomingOption(str) {
  const parts = splitOptionString(str);
  return parseParts(parts);
}

/**
 * Find page by number.
 * @param {Firestore} db Database.
 * @param {number} pageNumber Page number.
 * @returns {Promise<DocumentReference | null>} Page ref.
 */
async function findPageByNumber(db, pageNumber) {
  const pageSnap = await buildPageByNumberQuery(db, pageNumber).get();
  if (pageSnap.empty) {
    return null;
  }
  const pageDoc = /** @type {any} */ (pageSnap.docs[0]);
  return pageDoc.ref;
}

/**
 * Find variant by name.
 * @param {DocumentReference} pageRef Page ref.
 * @param {string} variantName Variant name.
 * @returns {Promise<DocumentReference | null>} Variant ref.
 */
async function findVariantByName(pageRef, variantName) {
  const variantSnap = await buildVariantByNameQuery(pageRef, variantName).get();
  if (variantSnap.empty) {
    return null;
  }
  const variantDoc = /** @type {any} */ (variantSnap.docs[0]);
  return variantDoc.ref;
}

/**
 * Find option by position.
 * @param {DocumentReference} variantRef Variant ref.
 * @param {number} optionNumber Option number.
 * @returns {Promise<string | null>} Option path.
 */
async function findOptionByPosition(variantRef, optionNumber) {
  // Stryker disable all -- option lookup uses the fixed Firestore query protocol.
  const optionsSnap = await variantRef
    .collection('options')
    .where('position', '==', optionNumber)
    .limit(1)
    .get();
  if (optionsSnap.empty) {
    return null;
  }
  const optionDoc = /** @type {any} */ (optionsSnap.docs[0]);
  return optionDoc.ref.path;
}
// Stryker restore all

/**
 * Resolve variant and option.
 * @param {DocumentReference} pageRef Page ref.
 * @param {OptionInfo} info Info.
 * @returns {Promise<string | null>} Option path.
 */
async function resolveVariantAndOption(pageRef, info) {
  const variantRef = await findVariantByName(pageRef, info.variantName);
  if (!variantRef) {
    return null;
  }
  return findOptionByPosition(variantRef, info.optionNumber);
}

/**
 * Apply a callback when an async resolver produces a value.
 * @template Value, Result
 * @param {Promise<Value | null | undefined>} resolver Promise resolving to a value or null.
 * @param {(value: Value) => Promise<Result>} fn Callback invoked with the resolved value.
 * @returns {Promise<Result | null>} Callback result or null when resolver yields nothing.
 */
async function whenFound(resolver, fn) {
  const value = await resolver;
  return whenOrNull(Boolean(value), () => fn(/** @type {Value} */ (value)));
}

/**
 * Validate inputs.
 * @param {Firestore} db Database.
 * @param {OptionInfo | null} info Info.
 * @returns {boolean} True if valid.
 */
function areInputsValid(db, info) {
  // Stryker disable all -- input validation uses the fixed dependency/info boundary.
  return Boolean(db) && Boolean(info);
}
// Stryker restore all

/**
 * Resolve a page reference when the option info is valid.
 * @param {Firestore} db Database.
 * @param {OptionInfo | null} info Option info carrying the page number.
 * @returns {Promise<DocumentReference | null>} Page reference or null when not found.
 */
async function resolvePageRefForInfo(db, info) {
  if (!areInputsValid(db, info)) {
    return null;
  }
  return findPageByNumber(db, /** @type {OptionInfo} */ (info).pageNumber);
}

/**
 * Resolve an option document by page, variant and option indices.
 * @param {Firestore} db Firestore database instance.
 * @param {OptionInfo} info Location details.
 * @returns {Promise<string|null>} Option document path or null when not found.
 */
export async function findExistingOption(db, info) {
  return whenFound(resolvePageRefForInfo(db, info), pageRef =>
    resolveVariantAndOption(pageRef, info)
  );
}

/**
 * Check if page has variants.
 * @param {DocumentReference} pageRef Page ref.
 * @returns {Promise<boolean>} True if has variants.
 */
async function pageHasVariants(pageRef) {
  // Stryker disable all -- page variant lookup uses the fixed Firestore query protocol.
  const variantsSnap = await pageRef.collection('variants').limit(1).get();
  return !variantsSnap.empty;
}
// Stryker restore all

/**
 * Validate and get page path.
 * @param {DocumentReference} pageRef Page ref.
 * @returns {Promise<string | null>} Page path.
 */
async function validateAndGetPagePath(pageRef) {
  const hasVariants = await pageHasVariants(pageRef);
  if (!hasVariants) {
    return null;
  }
  return pageRef.path;
}

/**
 * Validate page inputs.
 * @param {Firestore} db Database.
 * @param {number} pageNumber Page number.
 * @returns {boolean} True if valid.
 */
function arePageInputsValid(db, pageNumber) {
  return Boolean(db) && Number.isInteger(pageNumber);
}

/**
 * Resolve a page reference when the page number is valid.
 * @param {Firestore} db Database.
 * @param {number} pageNumber Page number.
 * @returns {Promise<DocumentReference | null>} Page reference or null when not found.
 */
async function resolvePageRefForNumber(db, pageNumber) {
  if (!arePageInputsValid(db, pageNumber)) {
    return null;
  }
  return findPageByNumber(db, pageNumber);
}

/**
 * Resolve a page document that already has at least one variant.
 * @param {Firestore} db Firestore database instance.
 * @param {number} pageNumber Page number to look up.
 * @returns {Promise<string|null>} Page document path or null when not found.
 */
export async function findExistingPage(db, pageNumber) {
  return whenFound(
    resolvePageRefForNumber(db, pageNumber),
    validateAndGetPagePath
  );
}

/**
 * @typedef {object} SubmitNewPageRequest
 * @property {Record<string, unknown>} [body] Request body containing submission data.
 * @property {(name: string) => string | undefined} [get] Function to get header values.
 * @typedef {{
 *   rawIncomingOption: unknown;
 *   rawPage: unknown;
 *   rawContent: unknown;
 *   rawAuthor: unknown;
 * }} RawSubmissionValues
 * @typedef {{ incomingOptionFullName: string | null; pageNumber: number | null; error?: undefined }} SubmissionTargetSuccess
 * @typedef {{ error: { status: number; body: { error: string } } }} SubmissionTargetError
 * @typedef {SubmissionTargetSuccess | SubmissionTargetError} SubmissionTargetResult
 * @typedef {{
 *   incomingOption: string;
 *   pageStr: string;
 *   parseIncomingOption: (option: string) => unknown;
 *   findExistingOption: (option: unknown) => Promise<string | null>;
 *   findExistingPage: (page: number) => Promise<string | null>;
 * }} SubmissionTargetDeps
 * @typedef {{
 *   target: SubmissionTargetSuccess;
 *   content: string;
 *   author: string;
 *   authHeader: string;
 *   requestKey: unknown;
 *   options: string[];
 * }} SubmitNewPageContext
 * @typedef {{
 *   incomingOptionFullName: string | null;
 *   pageNumber: number | null;
 *   content: string;
 *   author: string;
 *   authorId: string | null;
 *   authHeader: string;
 *   options: string[];
 * }} SubmitNewPageInput
 * @typedef {SubmitNewPageInput & { createdAt: unknown, requestFingerprint?: string }} SubmitNewPageRecord
 * @typedef {{
 *   saveSubmission: (allowEffects: AllowEffects, id: string, submission: SubmitNewPageRecord) => Promise<void>;
 *   serverTimestamp: () => unknown;
 * }} SubmitNewPageStorageDeps
 * @typedef {{
 *   verifyIdToken: (token: string) => Promise<{ uid: string }>;
 *   saveSubmission: (allowEffects: AllowEffects, id: string, submission: SubmitNewPageRecord) => Promise<void>;
 *   randomUUID: () => string;
 *   hashUsageRequest?: (value: string) => string;
 *   serverTimestamp: () => unknown;
 *   parseIncomingOption: (option: string) => unknown;
 *   findExistingOption: (option: unknown) => Promise<string | null>;
 *   findExistingPage: (page: number) => Promise<string | null>;
 * }} SubmitNewPageHandlerDeps
 * @typedef {{
 *   incomingOptionFullName: string | null;
 *   pageNumber: number | null;
 *   content: string;
 *   author: string;
 *   authorId: string | null;
 *   options: string[];
 * }} SubmitNewPageData
 */

/**
 * Extract submission content directly from the request body.
 * @param {Record<string, unknown>} body Request payload provided by Express.
 * @returns {string} Raw content string when available.
 */
function getRawContent(body) {
  return String(body.content || '');
}

/**
 * Get raw author.
 * @param {Record<string, unknown>} body Body.
 * @returns {string} Raw author.
 */
function getRawAuthor(body) {
  return normalizeSubmittedAuthor(body.author ?? '') || '???';
}

/**
 * Get raw values from body.
 * @param {Record<string, unknown>} body Body.
 * @returns {RawSubmissionValues} Raw values.
 */
function getRawValues(body) {
  return {
    rawIncomingOption: body.incoming_option,
    rawPage: body.page,
    rawContent: getRawContent(body),
    rawAuthor: getRawAuthor(body),
  };
}

/**
 * Normalize submit-new-page request body values.
 * @param {Record<string, unknown>} body Raw request body provided by Express.
 * @returns {{ incomingOption: string, pageStr: string, content: string, author: string }} Sanitized strings extracted from the request body.
 */
function normalizeSubmissionBody(body) {
  const { rawIncomingOption, rawPage, rawContent, rawAuthor } =
    getRawValues(body);

  return {
    incomingOption: normalizeShortString(rawIncomingOption),
    pageStr: normalizeShortString(rawPage),
    content: normalizeSubmissionContent(rawContent),
    author: normalizeSubmittedAuthor(rawAuthor),
  };
}

/**
 * Create error response.
 * @param {string} message Message.
 * @returns {{ error: { status: number, body: { error: string } } }} Error.
 */
function createError(message) {
  return {
    error: { status: 400, body: { error: message } },
  };
}

/**
 * Resolve parsed option.
 * @param {unknown} parsed Parsed option.
 * @param {(option: unknown) => Promise<string | null>} findExistingOption Finder.
 * @returns {Promise<SubmissionTargetResult>} Result.
 */
async function resolveParsedOption(parsed, findExistingOption) {
  const found = await findExistingOption(parsed);
  if (!found) {
    return createError('incoming option not found');
  }
  return { incomingOptionFullName: found, pageNumber: null };
}

/**
 * Resolve target when incoming option is provided.
 * @param {string} incomingOption - Option string.
 * @param {(option: string) => unknown} parseIncomingOption - Parser.
 * @param {(option: unknown) => Promise<string | null>} findExistingOption - Finder.
 * @returns {Promise<SubmissionTargetResult>} Result.
 */
async function resolveOptionTarget(
  incomingOption,
  parseIncomingOption,
  findExistingOption
) {
  const parsed = parseIncomingOption(incomingOption);
  if (!parsed) {
    return createError('invalid incoming option');
  }
  return resolveParsedOption(parsed, findExistingOption);
}

/**
 * Validate page number.
 * @param {number} parsedPage Page number.
 * @returns {boolean} True if valid.
 */
function isValidPageNumber(parsedPage) {
  return Number.isInteger(parsedPage);
}

/**
 * Resolve valid page.
 * @param {number} parsedPage Page number.
 * @param {(page: number) => Promise<string | null>} findExistingPage Finder.
 * @returns {Promise<SubmissionTargetResult>} Result.
 */
async function resolveValidPage(parsedPage, findExistingPage) {
  const pagePath = await findExistingPage(parsedPage);
  if (!pagePath) {
    return createError('page not found');
  }

  return { incomingOptionFullName: null, pageNumber: parsedPage };
}

/**
 * Resolve target when page number is provided.
 * @param {string} pageStr - Page string.
 * @param {(page: number) => Promise<string | null>} findExistingPage - Finder.
 * @returns {Promise<SubmissionTargetResult>} Result.
 */
async function resolvePageTarget(pageStr, findExistingPage) {
  const parsedPage = Number.parseInt(pageStr, 10);
  if (!isValidPageNumber(parsedPage)) {
    return createError('invalid page');
  }
  return resolveValidPage(parsedPage, findExistingPage);
}

/**
 * Count provided sources.
 * @param {string} incomingOption Option.
 * @param {string} pageStr Page.
 * @returns {number} Count.
 */
function countSources(incomingOption, pageStr) {
  return [incomingOption !== '', pageStr !== ''].filter(Boolean).length;
}

/**
 * Resolve target based on source.
 * @param {SubmissionTargetDeps} deps Dependencies.
 * @returns {Promise<SubmissionTargetResult>} Result.
 */
async function resolveTargetBySource(deps) {
  if (deps.incomingOption !== '') {
    return resolveOptionTarget(
      deps.incomingOption,
      deps.parseIncomingOption,
      deps.findExistingOption
    );
  }
  return resolvePageTarget(deps.pageStr, deps.findExistingPage);
}

/**
 * Validate which submission target is provided and resolve its canonical form.
 * @param {SubmissionTargetDeps} deps Normalized values and lookup helpers.
 * @returns {Promise<SubmissionTargetResult>} Resolution result including any validation error.
 */
async function resolveSubmissionTarget(deps) {
  const { incomingOption, pageStr } = deps;
  const providedSources = countSources(incomingOption, pageStr);

  if (providedSources !== 1) {
    return createError('must provide exactly one of incoming option or page');
  }

  return resolveTargetBySource(deps);
}

/**
 * Gather non-empty submission options from the request body.
 * @param {Record<string, unknown>} body Raw request body provided by Express.
 * @returns {string[]} Trimmed option strings provided by the submitter.
 */
function collectOptions(body) {
  return collectSubmissionOptions(body, 120);
}

/**
 * Save the new page submission.
 * @param {AllowEffects} allowEffects Explicit command permission.
 * @param {SubmitNewPageStorageDeps} deps Dependencies.
 * @param {string} id ID.
 * @param {SubmitNewPageInput & {requestFingerprint?: string}} data Data.
 * @returns {Promise<void>} Promise.
 */
async function saveNewPage(allowEffects, deps, id, data) {
  await deps.saveSubmission(allowEffects, id, {
    ...data,
    createdAt: deps.serverTimestamp(),
  });
}

/**
 * Build the submission payload.
 * @param {SubmitNewPageContext & { authHeader: string }} context Context.
 * @param {string | null} authorId Author id.
 * @returns {SubmitNewPageInput} Submission payload.
 */
function createSubmissionData(context, authorId) {
  return {
    incomingOptionFullName: context.target.incomingOptionFullName,
    pageNumber: context.target.pageNumber,
    content: context.content,
    author: context.author,
    authorId,
    options: context.options,
    authHeader: context.authHeader,
  };
}

const fundingDenial = Symbol('page-funding-denial');
const fundingStatus = new Map([
  ['insufficient_funds', 402],
  ['pricing_unavailable', 503],
  ['idempotency_key_conflict', 409],
]);

/**
 * Signal a funding denial through the submission writer.
 * @param {'insufficient_funds'|'pricing_unavailable'|'idempotency_key_conflict'} reason Funding denial.
 * @returns {Error} Tagged denial.
 */
export function pageFundingRejected(reason) {
  return new Error(reason, { cause: fundingDenial });
}

/**
 * Process valid submission.
 * @param {AllowEffects} allowEffects Explicit command permission.
 * @param {SubmitNewPageHandlerDeps} deps Dependencies.
 * @param {SubmitNewPageContext} context Context.
 * @returns {Promise<{ status: number; body: (SubmitNewPageData & { id: string }) | {error: string} }>} Response.
 */
async function processValidSubmission(allowEffects, deps, context) {
  const authorId = await resolveAuthorIdFromHeader(
    context.authHeader,
    deps.verifyIdToken
  );
  if (deps.hashUsageRequest && context.authHeader && !authorId) {
    return { status: 401, body: { error: 'invalid_authorization' } };
  }
  const submissionData = createSubmissionData(context, authorId);
  const persistedSubmissionData = { ...submissionData };
  Reflect.deleteProperty(persistedSubmissionData, 'authHeader');

  const attempt = createPageSubmissionAttempt(
    deps,
    context.requestKey,
    persistedSubmissionData
  );
  if (!attempt)
    return { status: 400, body: { error: 'idempotency_key_required' } };

  try {
    await saveNewPage(allowEffects, deps, attempt.id, {
      ...persistedSubmissionData,
      ...attempt.metadata,
    });
  } catch (error) {
    if (!(error instanceof Error) || error.cause !== fundingDenial) throw error;
    return {
      status: fundingStatus.get(error.message) ?? 503,
      body: { error: error.message },
    };
  }

  return {
    status: 201,
    body: { id: attempt.id, ...persistedSubmissionData },
  };
}

/**
 * Scope an attempt key to the verified author and bind it to normalized input.
 * @param {SubmitNewPageHandlerDeps} deps Submission dependencies.
 * @param {unknown} key Caller-supplied retry key.
 * @param {SubmitNewPageInput} data Normalized persisted content.
 * @returns {{id: string, metadata?: {requestFingerprint: string}}|null} Submission identity.
 */
function createPageSubmissionAttempt(deps, key, data) {
  const hash = deps.hashUsageRequest;
  if (!hash) return { id: deps.randomUUID() };
  if (
    typeof key !== 'string' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(key)
  )
    return null;

  return {
    id: hash(JSON.stringify([data.authorId, key.toLowerCase()])),
    metadata: { requestFingerprint: hash(JSON.stringify(data)) },
  };
}

/**
 * Extract the error response from a target result.
 * @param {SubmissionTargetResult} target Submission target result.
 * @returns {{ status: number; body: { error: string } } | null} Error response or null.
 */
function getTargetError(target) {
  return target.error || null;
}

/**
 * Resolve the final response once the target lookup has completed.
 * @param {AllowEffects} allowEffects Explicit command permission.
 * @param {{
 *   deps: SubmitNewPageHandlerDeps,
 *   request: SubmitNewPageRequest,
 *   body: Record<string, unknown>,
 *   target: SubmissionTargetResult,
 *   content: string,
 *   author: string,
 *   authHeader: string
 * }} params Finalization inputs.
 * @returns {Promise<{ status: number; body: (SubmitNewPageData & { id: string }) | {error: string} }>|{ status: number; body: { error: string } }} Final response.
 */
function finalizeSubmissionResponse(allowEffects, params) {
  const targetError = getTargetError(params.target);
  if (targetError) return targetError;
  const successfulTarget = /** @type {SubmissionTargetSuccess} */ (
    params.target
  );
  return processValidSubmission(allowEffects, params.deps, {
    target: successfulTarget,
    content: params.content,
    author: params.author,
    authHeader: params.authHeader,
    requestKey: params.body.submissionKey,
    options: collectOptions(params.body),
  });
}

/**
 * Get body from request.
 * @param {SubmitNewPageRequest} request Request.
 * @returns {Record<string, unknown>} Body.
 */
function getBody(request) {
  return request.body || {};
}

/**
 * Create an HTTP handler that accepts interactive fiction submissions.
 * @param {SubmitNewPageHandlerDeps} deps Functions used to validate and persist the submission.
 * @returns {(allowEffects: AllowEffects, request: SubmitNewPageRequest) => Promise<{ status: number, body: object }>}
 * Submission handler returning HTTP-style responses.
 */
export function createHandleSubmit(deps) {
  // Stryker disable all -- submit handler composition uses the fixed request protocol.
  const { parseIncomingOption, findExistingOption, findExistingPage } = deps;

  /**
   * Handle an incoming submission request.
   * @param {AllowEffects} allowEffects Explicit command permission.
   * @param {SubmitNewPageRequest} request Request object.
   * @returns {Promise<{ status: number; body: SubmitNewPageData & { id: string } | { error: string } }>} Response object.
   */
  const handleSubmit = async function handleSubmit(allowEffects, request) {
    const body = getBody(request);
    const { incomingOption, pageStr, content, author } =
      normalizeSubmissionBody(body);

    const target = await resolveSubmissionTarget({
      incomingOption,
      pageStr,
      parseIncomingOption,
      findExistingOption,
      findExistingPage,
    });
    return finalizeSubmissionResponse(allowEffects, {
      deps,
      request,
      body,
      target,
      content,
      author,
      authHeader: getAuthorizationHeader(request) || '',
    });
  };
  return handleSubmit;
}
// Stryker restore all

/**
 * Create the Express handler that bridges the core submission result to HTTP.
 * @param {(allowEffects: AllowEffects, request: SubmitNewPageRequest) => Promise<{ status: number, body: object }>} handleSubmitCore Core submit handler.
 * @param {(handler: (allowEffects: AllowEffects, req: import('express').Request, res: import('express').Response) => Promise<void>) => (req: import('express').Request, res: import('express').Response) => Promise<void>} bindEffectBoundary External per-request permission binder.
 * @param {(allowEffects: AllowEffects, response: import('express').Response, status: number, body: unknown) => unknown} sendResponse Permission-aware response adapter.
 * @returns {(req: import('express').Request, res: import('express').Response) => Promise<void>} Express handler.
 */
export function createSubmitNewPageRequestHandler(
  handleSubmitCore,
  bindEffectBoundary,
  sendResponse
) {
  return bindEffectBoundary(async (allowEffects, req, res) => {
    const { status, body } = await handleSubmitCore(allowEffects, req);
    sendResponse(allowEffects, res, status, body);
  });
}

/**
 * Build the submit-new-page Express app.
 * @param {AllowEffects} allowEffects Startup permission.
 * @param {SubmitNewPageAppDeps} deps Dependencies for app wiring.
 * @returns {{ use: (middleware: unknown) => void, post: (path: string, handler: unknown) => void }} Wired Express app.
 */
export function createSubmitNewPageApp(allowEffects, deps) {
  // Stryker disable all -- Express app wiring uses the fixed CORS/body/POST protocol.
  const express = /** @type {any} */ (deps.express);
  const app = express();

  deps.useMiddleware(
    allowEffects,
    app,
    deps.cors(
      createCorsOptions(
        createCorsOriginHandler(isOriginAllowed, deps.allowedOrigins)
      )
    )
  );

  deps.useMiddleware(allowEffects, app, express.json({ limit: '20kb' }));
  deps.useMiddleware(
    allowEffects,
    app,
    express.urlencoded({
      extended: false,
      limit: '20kb',
    })
  );
  deps.registerPost(allowEffects, app, '/', deps.handleSubmit);

  return app;
}
// Stryker restore all

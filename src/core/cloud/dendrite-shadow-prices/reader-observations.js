import { parseObservationWindow } from '../../../logic/boundary/cloud/observation-window.js';

/** @typedef {{requestMethod?: string, requestUrl?: string, status?: number, cacheLookup?: boolean, cacheFillBytes?: string, responseSize?: string}} ReaderRequest */
/** @typedef {{timestamp: string, insertId: string, logName: string, httpRequest: ReaderRequest, jsonPayload?: {parentInsertId?: string, cacheId?: string, statusDetails?: string}}} ReaderLog */
/** @typedef {{cacheLookups: number, servedCacheBytes: number, backendResponseBytesWithCacheFill: number, cacheFillBytes: number}} CacheMeters */

/**
 * Index deduplicated logs for the observation day and mark ambiguous parent IDs.
 * @param {ReaderLog[]} entries Projected request and origin logs.
 * @param {string} observationDate UTC usage day.
 * @returns {{dailyEntries: ReaderLog[], parents: Map<string, ReaderRequest | null>}} Windowed logs and their parent index.
 */
function indexReaderLogs(entries, observationDate) {
  const result = parseObservationWindow(observationDate);
  if (!result.ok) throw new TypeError(result.error);
  const { windowStart, windowEnd } = result.value;
  if (!Array.isArray(entries))
    throw new TypeError('Expected a JSON array of load balancer logs');

  const seen = new Set();
  /** @type {Map<string, ReaderRequest | null>} */
  const parents = new Map();
  const dailyEntries = entries
    .filter(({ timestamp, httpRequest, jsonPayload }) => {
      const loggedAt = new Date(timestamp);
      if (typeof timestamp !== 'string' || Number.isNaN(Number(loggedAt)))
        throw new TypeError('Invalid log timestamp');
      return (
        loggedAt >= windowStart &&
        loggedAt < windowEnd &&
        (httpRequest?.requestMethod === 'GET' ||
          httpRequest?.cacheLookup === true ||
          Boolean(jsonPayload?.parentInsertId))
      );
    })
    .filter(({ timestamp, insertId, logName }) => {
      if (!insertId || !logName) throw new TypeError('Missing log identity');
      const logKey = JSON.stringify([logName, timestamp, insertId]);
      if (seen.has(logKey)) return false;
      seen.add(logKey);
      return true;
    });

  for (const { logName, insertId, httpRequest, jsonPayload } of dailyEntries) {
    if (jsonPayload?.parentInsertId) continue;
    const key = JSON.stringify([logName, insertId]);
    parents.set(key, parents.has(key) ? null : httpRequest);
  }

  return { dailyEntries, parents };
}

/** @type {[string, RegExp][]} */
const readerRoutes = [
  ['open-new-story-form', /^\/new-story\.html$/],
  ['open-new-page-form', /^\/new-page\.html$/],
  ['read-dendrite-help', /^\/(?:about|manual|writer\/index)\.html$/],
  ['browse-story-index', /^(?:\/|\/index\.html|\/contents\/\d+\.html)$/],
  ['read-story-contribution', /^\/p\/\d+[a-z]*\.html$/],
  ['browse-story-alternatives', /^\/p\/\d+-alts\.html$/],
  [
    'read-public-author-page',
    /^\/a\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.html$/i,
  ],
  ['view-dendrite-stats', /^\/stats\.html$/],
];

/**
 * @param {ReaderRequest} request Projected request.
 * @returns {string | null} Matched intent.
 */
function classifyRoute(request) {
  const url = new URL(request.requestUrl ?? '');
  if (url.hostname !== 'www.dendritestories.co.nz') return null;
  return (
    readerRoutes.find(([, pattern]) => pattern.test(url.pathname))?.[0] ?? null
  );
}

/**
 * @param {string | undefined} value Logged byte count.
 * @returns {number} Validated byte count.
 */
function readByteCount(value) {
  const bytes = Number(value ?? 0);
  if (!Number.isSafeInteger(bytes) || bytes < 0)
    throw new TypeError('Invalid response byte count');
  return bytes;
}

/**
 * @param {Record<string, Record<string, CacheMeters>>} cacheLocations Existing rollup.
 * @param {string | undefined} cacheId Logged cache identity.
 * @param {string | null} intent Classified route.
 * @param {CacheMeters} usage Usage for this log.
 * @returns {void}
 */
function accumulateCacheLocation(cacheLocations, cacheId, intent, usage) {
  if (!usage.cacheLookups && !usage.servedCacheBytes && !usage.cacheFillBytes)
    return;
  const location = /^[A-Z]{3}(?=-|$)/.exec(cacheId ?? '')?.[0] ?? 'unknown';
  const intentsAtLocation = (cacheLocations[location] ??= {});
  const meters = (intentsAtLocation[intent ?? 'unclassified'] ??= {
    cacheLookups: 0,
    servedCacheBytes: 0,
    cacheFillBytes: 0,
    backendResponseBytesWithCacheFill: 0,
  });
  meters.cacheLookups += usage.cacheLookups;
  meters.servedCacheBytes += usage.servedCacheBytes;
  meters.cacheFillBytes += usage.cacheFillBytes;
  meters.backendResponseBytesWithCacheFill +=
    usage.backendResponseBytesWithCacheFill;
}

/** @type {Map<string, 'cacheHits' | 'validatedHits' | 'backendResponses'>} */
const cacheOutcomes = new Map([
  ['response_from_cache', 'cacheHits'],
  ['byte_range_caching', 'cacheHits'],
  ['response_from_cache_validated', 'validatedHits'],
  ['response_sent_by_backend', 'backendResponses'],
]);
/**
 * Reduce projected load balancer logs to private daily intent totals.
 * @param {ReaderLog[]} entries Projected request and origin log entries.
 * @param {string} observationDate UTC usage day.
 * @returns {object} Aggregate counts with no request identifiers.
 */
export function summarizeReaderObservations(entries, observationDate) {
  const totals = Object.fromEntries(
    readerRoutes.map(([intent]) => [
      intent,
      {
        requests: 0,
        responses2xx: 0,
        responses304: 0,
        responseBytes: 0,
        cacheLookups: 0,
        servedCacheBytes: 0,
        backendResponseBytesWithCacheFill: 0,
        cacheFillBytes: 0,
        cacheHits: 0,
        validatedHits: 0,
        backendResponses: 0,
        otherResponses: 0,
        loggedOriginSubrequests: 0,
      },
    ])
  );
  /** @type {Record<string, Record<string, CacheMeters>>} */
  const cacheLocations = {};
  let unclassifiedCacheLookups = 0;
  let unclassifiedServedCacheBytes = 0;
  let unclassifiedCacheFillBytes = 0;
  let unclassifiedBackendResponseBytesWithCacheFill = 0;
  const { dailyEntries, parents } = indexReaderLogs(entries, observationDate);

  let unresolvedOriginFillBytes = 0;
  for (const { logName, httpRequest, jsonPayload } of dailyEntries) {
    const parentId = jsonPayload?.parentInsertId;
    const parent = parentId
      ? parents.get(JSON.stringify([logName, parentId]))
      : httpRequest;
    const intent =
      parent?.requestMethod === 'GET' ? classifyRoute(parent) : null;
    const usage = intent === null ? undefined : totals[intent];
    if (parentId && usage) usage.loggedOriginSubrequests++;

    const reportedFillBytes = readByteCount(httpRequest?.cacheFillBytes);
    if (parentId && (!parent || readByteCount(parent.cacheFillBytes) > 0)) {
      unresolvedOriginFillBytes += reportedFillBytes;
      continue;
    }

    const outcome =
      cacheOutcomes.get(jsonPayload?.statusDetails ?? '') ?? 'otherResponses';
    const cacheLookups = Number(!parentId && httpRequest.cacheLookup === true);
    const servedFromCache =
      !parentId && (outcome === 'cacheHits' || outcome === 'validatedHits');
    const responseBytes = parentId
      ? 0
      : readByteCount(httpRequest.responseSize);
    const servedCacheBytes = servedFromCache ? responseBytes : 0;
    const cacheFillBytes = reportedFillBytes;
    const backendResponseBytesWithCacheFill =
      outcome === 'backendResponses' && cacheFillBytes > 0 ? responseBytes : 0;
    accumulateCacheLocation(cacheLocations, jsonPayload?.cacheId, intent, {
      cacheLookups,
      servedCacheBytes,
      cacheFillBytes,
      backendResponseBytesWithCacheFill,
    });
    if (!usage) {
      unclassifiedCacheLookups += cacheLookups;
      unclassifiedServedCacheBytes += servedCacheBytes;
      unclassifiedCacheFillBytes += cacheFillBytes;
      unclassifiedBackendResponseBytesWithCacheFill +=
        backendResponseBytesWithCacheFill;
      continue;
    }

    usage.cacheFillBytes += cacheFillBytes;
    if (parentId) continue;

    const status = httpRequest.status ?? 0;
    usage.requests++;
    usage.responses2xx += Number(status >= 200 && status < 300);
    usage.responses304 += Number(status === 304);
    usage.responseBytes += responseBytes;
    usage.cacheLookups += cacheLookups;
    usage.servedCacheBytes += servedCacheBytes;
    usage.backendResponseBytesWithCacheFill +=
      backendResponseBytesWithCacheFill;
    usage[outcome]++;
  }
  return {
    schemaVersion: 2,
    unresolvedOriginFillBytes,
    observationDate,
    inputRows: entries.length,
    unclassifiedCacheLookups,
    unclassifiedServedCacheBytes,
    unclassifiedCacheFillBytes,
    unclassifiedBackendResponseBytesWithCacheFill,
    intents: totals,
    cacheLocations,
  };
}

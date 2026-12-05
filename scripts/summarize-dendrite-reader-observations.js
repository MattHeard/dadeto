import { readFileSync } from 'node:fs';

const observationDate = process.argv[2];
const windowStart = new Date(`${observationDate}T00:00:00Z`);
if (
  Number.isNaN(+windowStart) ||
  windowStart.toISOString().slice(0, 10) !== observationDate
) {
  throw new TypeError('Expected an observation date in YYYY-MM-DD format');
}
const windowEnd = new Date(+windowStart + 86_400_000);
const entries = JSON.parse(readFileSync(0, 'utf8'));
if (!Array.isArray(entries))
  throw new TypeError('Expected a JSON array of load balancer logs');

const readerRoutes = [
  ['browse-story-index', /^(?:\/|\/index\.html|\/contents\/\d+\.html)$/],
  ['read-story-contribution', /^\/p\/\d+[a-z]*\.html$/],
  ['browse-story-alternatives', /^\/p\/\d+-alts\.html$/],
  [
    'read-public-author-page',
    /^\/a\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.html$/i,
  ],
  ['view-dendrite-stats', /^\/stats\.html$/],
];

function classifyRoute(request) {
  const url = new URL(request.requestUrl);
  if (url.hostname !== 'www.dendritestories.co.nz') return null;
  return (
    readerRoutes.find(([, pattern]) => pattern.test(url.pathname))?.[0] ?? null
  );
}

function readByteCount(value) {
  const bytes = Number(value ?? 0);
  if (!Number.isSafeInteger(bytes) || bytes < 0)
    throw new TypeError('Invalid response byte count');
  return bytes;
}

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
      cacheFillBytes: 0,
      cacheHits: 0,
      validatedHits: 0,
      backendResponses: 0,
      otherResponses: 0,
      loggedOriginSubrequests: 0,
    },
  ])
);
const cacheOutcomes = new Map([
  ['response_from_cache', 'cacheHits'],
  ['byte_range_caching', 'cacheHits'],
  ['response_from_cache_validated', 'validatedHits'],
  ['response_sent_by_backend', 'backendResponses'],
]);
const seen = new Set();
let unclassifiedCacheLookups = 0;
let unclassifiedServedCacheBytes = 0;
let unclassifiedCacheFillBytes = 0;
for (const {
  timestamp,
  insertId,
  logName,
  httpRequest,
  jsonPayload,
} of entries) {
  const loggedAt = new Date(timestamp);
  if (typeof timestamp !== 'string' || Number.isNaN(+loggedAt))
    throw new TypeError('Invalid log timestamp');
  if (
    loggedAt < windowStart ||
    loggedAt >= windowEnd ||
    (httpRequest?.requestMethod !== 'GET' && httpRequest?.cacheLookup !== true)
  )
    continue;
  const intent =
    httpRequest.requestMethod === 'GET' ? classifyRoute(httpRequest) : null;
  if (!insertId || !logName) throw new TypeError('Missing log identity');
  const logKey = JSON.stringify([logName, timestamp, insertId]);
  if (seen.has(logKey)) continue;
  seen.add(logKey);

  if (!intent) {
    if (jsonPayload?.parentInsertId) continue;
    unclassifiedCacheLookups += Number(httpRequest.cacheLookup === true);
    const outcome = cacheOutcomes.get(jsonPayload?.statusDetails);
    if (outcome === 'cacheHits' || outcome === 'validatedHits') {
      unclassifiedServedCacheBytes += readByteCount(httpRequest.responseSize);
    }
    unclassifiedCacheFillBytes += readByteCount(httpRequest.cacheFillBytes);
    continue;
  }

  const usage = totals[intent];
  if (jsonPayload?.parentInsertId) {
    usage.loggedOriginSubrequests++;
    continue;
  }

  const status = httpRequest.status;
  const outcome =
    cacheOutcomes.get(jsonPayload?.statusDetails) ?? 'otherResponses';
  usage.requests++;
  usage.responses2xx += Number(status >= 200 && status < 300);
  usage.responses304 += Number(status === 304);
  const responseBytes = readByteCount(httpRequest.responseSize);
  usage.responseBytes += responseBytes;
  usage.cacheLookups += Number(httpRequest.cacheLookup === true);
  if (outcome === 'cacheHits' || outcome === 'validatedHits') {
    usage.servedCacheBytes += responseBytes;
  }
  usage.cacheFillBytes += readByteCount(httpRequest.cacheFillBytes);
  usage[outcome]++;
}
process.stdout.write(
  JSON.stringify(
    {
      schemaVersion: 1,
      observationDate,
      inputRows: entries.length,
      unclassifiedCacheLookups,
      unclassifiedServedCacheBytes,
      unclassifiedCacheFillBytes,
      intents: totals,
    },
    null,
    2
  ) + '\n'
);

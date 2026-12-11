import { summarizeReaderObservations } from '../../../../src/core/cloud/dendrite-shadow-prices/reader-observations.js';

const day = '2026-12-04';
const timestamp = `${day}T08:00:00Z`;
const logName = 'requests';

/**
 * Create a projected log row for the story route.
 * @param {string} insertId Log identifier.
 * @param {object} request Request overrides.
 * @param {object} jsonPayload CDN fields.
 * @returns {object} Projected log row.
 */
function storyRow(insertId, request = {}, jsonPayload) {
  return {
    timestamp,
    insertId,
    logName,
    httpRequest: {
      requestMethod: 'GET',
      requestUrl: 'https://www.dendritestories.co.nz/p/123.html',
      ...request,
    },
    jsonPayload,
  };
}

test('joins unique origin fills and deduplicates replayed request logs', () => {
  const parent = storyRow(
    'parent',
    { status: 304, cacheLookup: true, responseSize: '5' },
    { statusDetails: 'response_from_cache_validated', cacheId: 'AMS-cache' }
  );
  const origin = storyRow(
    'child',
    { requestMethod: 'HEAD', cacheLookup: true, cacheFillBytes: '44' },
    { parentInsertId: 'parent', cacheId: 'AMS-cache' }
  );
  const result = summarizeReaderObservations(
    [origin, parent, origin, parent],
    day
  );
  expect(result).toMatchObject({
    unresolvedOriginFillBytes: 0,
    intents: {
      'read-story-contribution': {
        requests: 1,
        responses304: 1,
        cacheLookups: 1,
        cacheFillBytes: 44,
        loggedOriginSubrequests: 1,
      },
    },
    cacheLocations: {
      AMS: {
        'read-story-contribution': { servedCacheBytes: 5, cacheFillBytes: 44 },
      },
    },
  });
});

test('keeps overlapping, ambiguous and orphaned origin bytes unresolved', () => {
  const parent = storyRow(
    'paid',
    { cacheFillBytes: '10', responseSize: '15', status: 200 },
    { statusDetails: 'response_sent_by_backend' }
  );
  const ambiguous = storyRow('ambiguous');
  const child = (insertId, parentInsertId) =>
    storyRow(insertId, { cacheFillBytes: '4' }, { parentInsertId });
  const result = summarizeReaderObservations(
    [
      parent,
      ambiguous,
      { ...ambiguous, timestamp: `${day}T09:00:00Z` },
      child('overlap', 'paid'),
      child('amb', 'ambiguous'),
      child('orphan', 'missing'),
    ],
    day
  );
  expect(result).toMatchObject({
    unresolvedOriginFillBytes: 12,
    intents: {
      'read-story-contribution': {
        cacheFillBytes: 10,
        backendResponseBytesWithCacheFill: 15,
        responses2xx: 1,
        loggedOriginSubrequests: 1,
      },
    },
  });
});

test('keeps non-intent usage in unclassified totals and excludes out-of-window logs', () => {
  const rows = [
    storyRow(
      'other-host',
      {
        requestUrl: 'https://example.com/p/123.html',
        cacheLookup: true,
        responseSize: '9',
      },
      { statusDetails: 'response_from_cache' }
    ),
    storyRow(
      'other-route',
      {
        requestUrl: 'https://www.dendritestories.co.nz/assets/theme.css',
        responseSize: '6',
        cacheFillBytes: '8',
      },
      { statusDetails: 'response_sent_by_backend' }
    ),
    storyRow('head', { requestMethod: 'HEAD', cacheLookup: true }),
    storyRow('post', { requestMethod: 'POST' }),
    { timestamp },
    { ...storyRow('early'), timestamp: '2026-12-03T23:59:59Z' },
    { ...storyRow('late'), timestamp: '2026-12-05T00:00:00Z' },
  ];
  expect(summarizeReaderObservations(rows, day)).toMatchObject({
    unclassifiedCacheLookups: 2,
    unclassifiedServedCacheBytes: 9,
    unclassifiedCacheFillBytes: 8,
    unclassifiedBackendResponseBytesWithCacheFill: 6,
    intents: { 'read-story-contribution': { requests: 0 } },
  });
});

test.each([
  [[], '2026-12-32', 'observation date'],
  [[], '2026-11-31', 'observation date'],
  [{}, day, 'JSON array'],
  [[{ ...storyRow('a'), timestamp: null }], day, 'log timestamp'],
  [[{ ...storyRow('a'), timestamp: 'invalid' }], day, 'log timestamp'],
  [[storyRow('')], day, 'log identity'],
  [[{ ...storyRow('a'), logName: '' }], day, 'log identity'],
  [[storyRow('missing-url', { requestUrl: undefined })], day, 'Invalid URL'],
  [[storyRow('bad', { responseSize: '-1' })], day, 'byte count'],
  [[storyRow('bad', { responseSize: '0.5' })], day, 'byte count'],
])('rejects invalid reader evidence %#', (rows, date, message) => {
  expect(() => summarizeReaderObservations(rows, date)).toThrow(message);
});

test('attributes the forms and help pages without recording query parameters', () => {
  const paths = ['new-story', 'new-page', 'writer/index', 'manual', 'about'];
  const rows = paths.map(path =>
    storyRow(path, {
      requestUrl: `https://www.dendritestories.co.nz/${path}.html?private=ignored`,
      status: 200,
    })
  );
  const summary = summarizeReaderObservations(rows, day);
  expect(summary.intents).toMatchObject({
    'open-new-story-form': { requests: 1 },
    'open-new-page-form': { requests: 1 },
    'read-dendrite-help': { requests: 3 },
  });
  expect(JSON.stringify(summary)).not.toContain('private');
});

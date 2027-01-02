import { jest } from '@jest/globals';
import { createCdnEvidenceCollector } from '../../../../src/core/cloud/dendrite-shadow-prices/collect-evidence.js';

const config = {
  project: 'demo-project',
  table: 'demo-project.billing.gcp_billing_export_resource_v1_demo',
  sourceCommit: 'a'.repeat(40),
};
const scheduledAt = '2026-12-05T00:17:00+01:00';
const valuationDate = '2026-12-05';
const usageDate = '2026-12-02';
const billRow = { f: [{ v: '1' }] };
const okBilling = {
  jobComplete: true,
  rows: [billRow],
  schema: { fields: [{ name: 'quantity' }] },
};

/**
 * @param {object} billing BigQuery response.
 * @param {Function} logPage Returns a Logging response page.
 * @returns {object} Configured fake API adapter.
 */
function api(billing = okBilling, logPage = () => ({})) {
  return {
    billing: { query: 'FROM __BILLING_TABLE__', sha256: 'query digest' },
    request: jest.fn(async ({ url, data }) => ({
      data: url.includes('bigquery') ? billing : logPage(data),
    })),
  };
}

test('collects paginated usage at the original UTC cutoff and saves only aggregates', async () => {
  const opaqueId = '00000000-0000-0000-0000-000000000001';
  const client = api(okBilling, ({ filter, pageToken }) => {
    if (filter.includes('cloud_function')) {
      return {
        entries: [
          { timestamp: `${usageDate}T00:00:00Z` },
          {
            timestamp: `${usageDate}T00:00:00Z`,
            jsonPayload: {
              event: 'dendrite.intent.observation',
              schemaVersion: 1,
              intentId: 'start-story',
              stage: 'enqueue',
              elapsedMs: 1,
              writeCompleted: true,
              attemptId: opaqueId,
              correlationId: opaqueId,
            },
          },
        ],
      };
    }
    if (!pageToken) return { nextPageToken: 'next' };
    return {
      entries: [
        {
          timestamp: `${usageDate}T00:00:00Z`,
          insertId: 'sensitive-request-id',
          logName: 'requests',
          httpRequest: {
            requestMethod: 'GET',
            requestUrl: 'https://www.dendritestories.co.nz/',
            status: 200,
          },
        },
      ],
    };
  });

  const bytes = await createCdnEvidenceCollector(client, config)(
    scheduledAt,
    valuationDate
  );
  expect(JSON.parse(bytes)).toMatchObject({
    billing: [{ quantity: '1' }],
    billingQuerySha256: 'query digest',
    cutoff: '2026-12-04T23:17:00.000Z',
    observationDate: usageDate,
    valuationDate,
    reader: {
      inputRows: 1,
      intents: { 'browse-story-index': { responses2xx: 1 } },
    },
    writing: {
      'start-story': { submissions: 1 },
      'write-story-page': { submissions: 0 },
    },
  });
  expect(bytes.toString()).not.toContain(opaqueId);
  expect(bytes.toString()).not.toContain('sensitive-request-id');
  expect(client.request).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        query: `FROM ${config.table}`,
        maximumBytesBilled: '5368709120',
        queryParameters: expect.arrayContaining([
          expect.objectContaining({
            name: 'usage_day',
            parameterValue: { value: usageDate },
          }),
        ]),
      }),
    })
  );
});

test.each([
  { project: undefined },
  { project: 'bad project' },
  { table: undefined },
  { table: 'invalid' },
  { sourceCommit: undefined },
  { sourceCommit: 'latest' },
])('rejects invalid billing configuration %#', override => {
  expect(() =>
    createCdnEvidenceCollector(api(), { ...config, ...override })
  ).toThrow('Expected configured project');
});

test.each([
  { jobComplete: false },
  { pageToken: 'partial' },
  { rows: undefined },
  { rows: [] },
  { rows: Array(10_001).fill(billRow) },
])('rejects an incomplete BigQuery response %#', override => {
  const collect = createCdnEvidenceCollector(
    api({ ...okBilling, ...override }),
    config
  );
  return expect(collect(scheduledAt, valuationDate)).rejects.toThrow(
    'complete bounded billing export'
  );
});

test.each([
  { entries: Array(10_000).fill({}) },
  { nextPageToken: 'never-ending-page' },
])('rejects a saturated Logging query %#', page => {
  const collect = createCdnEvidenceCollector(
    api(okBilling, () => page),
    config
  );
  return expect(collect(scheduledAt, valuationDate)).rejects.toThrow(
    'Log query exceeded its collection bounds'
  );
});

test('excludes blog traffic before applying the shared map log limit', async () => {
  const client = api(okBilling, ({ filter }) => {
    if (filter.includes('cloud_function')) return {};
    const pattern = filter.match(
      /NOT \(httpRequest.requestUrl =~ "\(\?i\)([^"]+)"/
    );
    if (!pattern) return { entries: Array(10000).fill({}) };
    const excluded = new RegExp(pattern[1], 'i');
    for (const host of [
      'mattheard.net',
      'www.mattheard.net',
      'staging.mattheard.net',
    ])
      expect(excluded.test(`https://${host}/`)).toBe(true);
    expect(excluded.test('https://www.dendritestories.co.nz/')).toBe(false);
    return {};
  });
  const result = await createCdnEvidenceCollector(client, config)(
    scheduledAt,
    valuationDate
  );
  expect(JSON.parse(result).reader.inputRows).toBe(0);
});

import { summarizeWritingObservations } from './writing-observations.js';
import { summarizeReaderObservations } from './reader-observations.js';

/** @typedef {{project?: string, table?: string, sourceCommit?: string}} CaptureConfig */
/** @typedef {{query: string, sha256: string}} BillingQuery */

const dayMs = 86_400_000;
const rowLimit = 10_000;
const logFields =
  'nextPageToken,entries(timestamp,insertId,logName,httpRequest(requestMethod,requestUrl,status,responseSize,cacheLookup,cacheFillBytes),jsonPayload)';

/**
 * @param {any} client Configured API adapter.
 * @param {{project: string, table: string, sourceCommit: string}} config Billing source.
 * @param {string} cutoff Exclusive export cutoff.
 * @returns {Promise<object[]>} Billing groups.
 */
async function readBilling(client, config, cutoff) {
  const { project, table } = config;
  const parameters = [
    ['usage_project', 'STRING', project],
    ['usage_day', 'DATE', observationDay(cutoff)],
    ['export_cutoff', 'TIMESTAMP', cutoff],
    ['resource_name', 'STRING', ''],
  ];
  const { data } = await client.request({
    url: `https://bigquery.googleapis.com/bigquery/v2/projects/${project}/queries`,
    method: 'POST',
    data: {
      query: client.billing.query.replace('__BILLING_TABLE__', table),
      useLegacySql: false,
      parameterMode: 'NAMED',
      queryParameters: parameters.map(([name, type, value]) => ({
        name,
        parameterType: { type },
        parameterValue: { value },
      })),
      maximumBytesBilled: '5368709120',
      timeoutMs: 120000,
      maxResults: rowLimit + 1,
    },
  });
  /** @type {{rows?: {f: {v: string | null}[]}[], schema: {fields: {name: string}[]}}} */
  const { rows, schema } = data;
  if (
    !data.jobComplete ||
    data.pageToken ||
    !rows?.length ||
    rows.length > rowLimit
  ) {
    throw new Error('Expected a complete bounded billing export result');
  }
  return rows.map(({ f }) =>
    Object.fromEntries(
      schema.fields.map(({ name }, index) => [name, f[index].v])
    )
  );
}

/**
 * @param {any} client Configured API adapter.
 * @param {string} project Google Cloud project.
 * @param {string} day UTC day.
 * @param {string} cutoff Exclusive receive cutoff.
 * @returns {Promise<object>} Aggregate observations.
 */
async function readReader(client, project, day, cutoff) {
  const dayEnd = new Date(Date.parse(day) + dayMs).toISOString();
  const filter = [
    'resource.type="http_load_balancer"',
    'resource.labels.url_map_name="prod-dendrite-url-map"',
    'NOT (httpRequest.requestUrl =~ "(?i)^https?://((www|staging)[.])?mattheard[.]net(:[0-9]+)?([/?]|$)")',
    '(httpRequest.requestMethod="GET" OR httpRequest.cacheLookup=true OR jsonPayload.parentInsertId:*)',
    `timestamp>="${day}T00:00:00Z"`,
    `timestamp<"${dayEnd}"`,
    `receiveTimestamp<"${cutoff}"`,
  ].join(' AND ');
  const entries = await readLogs(client, project, filter, logFields);
  return summarizeReaderObservations(entries, day);
}

/**
 * @param {any} client Configured API adapter.
 * @param {string} project Google Cloud project.
 * @param {string} day UTC day.
 * @param {string} cutoff Exclusive receive cutoff.
 * @returns {Promise<object>} Aggregate observations.
 */
async function readWriting(client, project, day, cutoff) {
  const filter = [
    'resource.type="cloud_function"',
    'resource.labels.function_name=~"^prod-"',
    'jsonPayload.event="dendrite.intent.observation"',
    '(jsonPayload.intentId="start-story" OR jsonPayload.intentId="write-story-page")',
    `timestamp>="${day}T00:00:00Z"`,
    `timestamp<"${cutoff}" AND receiveTimestamp<"${cutoff}"`,
  ];
  const entries = await readLogs(
    client,
    project,
    filter.join(' AND '),
    'nextPageToken,entries(timestamp,jsonPayload)'
  );
  return Object.fromEntries(
    ['start-story', 'write-story-page'].map(intent => [
      intent,
      summarizeWritingObservations(
        entries.filter(row => row.jsonPayload?.intentId === intent),
        day,
        cutoff,
        intent
      ),
    ])
  );
}

/**
 * @param {any} client Configured API adapter.
 * @param {string} project Google Cloud project.
 * @param {string} filter Cloud Logging filter.
 * @param {string} fields Requested field projection.
 * @returns {Promise<any[]>} Projected log entries.
 */
async function readLogs(client, project, filter, fields) {
  /** @type {any[]} */
  const entries = [];
  let pageToken;
  for (let page = 0; page < 100; page++) {
    /** @type {{data: {entries?: any[], nextPageToken?: string}}} */
    const { data } = await client.request({
      url: 'https://logging.googleapis.com/v2/entries:list',
      method: 'POST',
      params: { fields },
      data: {
        resourceNames: [`projects/${project}`],
        filter,
        pageSize: 1000,
        pageToken,
      },
    });
    entries.push(...(data.entries ?? []));
    if (entries.length >= rowLimit) break;
    pageToken = data.nextPageToken;
    if (!pageToken) return entries;
  }
  throw new Error('Log query exceeded its collection bounds');
}

/**
 * Collect the aggregate inputs for a scheduled shadow snapshot.
 * @param {{request: (options: any) => Promise<any>, billing: BillingQuery}} client Configured API adapter.
 * @param {CaptureConfig} config Project and release identity.
 * @returns {(scheduledAt: string, valuationDate: string) => Promise<Buffer>} Scheduled evidence capture.
 */
export function createCdnEvidenceCollector(client, config) {
  const { project, table, sourceCommit } = config;
  if (
    !project ||
    !/^[a-z][a-z0-9-]+$/.test(project) ||
    !table ||
    !/^[a-z][a-z0-9-]+\.[a-zA-Z0-9_]+\.gcp_billing_export_resource_v1_[a-zA-Z0-9_]+$/.test(
      table
    ) ||
    !sourceCommit ||
    !/^[a-f0-9]{40}$/.test(sourceCommit)
  ) {
    throw new TypeError(
      'Expected configured project, billing table and release SHA'
    );
  }
  return async (scheduledAt, valuationDate) => {
    const cutoff = new Date(scheduledAt).toISOString();
    const observationDate = observationDay(cutoff);
    const [billing, reader, writing] = await Promise.all([
      readBilling(client, { project, table, sourceCommit }, cutoff),
      readReader(client, project, observationDate, cutoff),
      readWriting(client, project, observationDate, cutoff),
    ]);
    return Buffer.from(
      JSON.stringify({
        schemaVersion: 1,
        observationDate,
        valuationDate,
        cutoff,
        sourceCommit,
        billingTable: table,
        billingQuerySha256: client.billing.sha256,
        billing,
        reader,
        writing,
      })
    );
  };
}

/**
 * @param {string} cutoff Original scheduled timestamp.
 * @returns {string} Latest full UTC usage day with at least 24 hours to export.
 */
function observationDay(cutoff) {
  const midnight = Date.parse(cutoff.slice(0, 10));
  const latestCompleteDay = midnight - 2 * dayMs;
  return new Date(latestCompleteDay).toISOString().substring(0, 10);
}

/**
 * Backfill missing completed UTC days after scheduled price verification.
 * @param {any} client Logging client.
 * @param {string} project Project ID.
 * @param {any} bucket Private history.
 * @param {number} now Epoch milliseconds.
 * @returns {Promise<void>} Completed capture.
 */
export async function publishActivity(client, project, bucket, now) {
  for (let offset = 1; offset <= 7; offset++) {
    const day = new Date(now - offset * dayMs).toISOString().slice(0, 10);
    const file = bucket.file(`prices/activity/${day}.json`);
    if ((await file.exists())[0]) continue;
    const end = new Date(Date.parse(day) + dayMs).toISOString();
    const reader = /** @type {any} */ (
      await readReader(client, project, day, new Date(now).toISOString())
    );
    const reports = await readLogs(
      client,
      project,
      [
        'resource.type="cloud_function"',
        'resource.labels.function_name="prod-report-for-moderation"',
        'jsonPayload.event="dendrite.intent.observation"',
        'jsonPayload.intentId="report-story-variant"',
        'jsonPayload.status>=200 AND jsonPayload.status<300',
        `timestamp>="${day}T00:00:00Z" AND timestamp<"${end}"`,
      ].join(' AND '),
      'nextPageToken,entries(jsonPayload(attemptId))'
    );
    const counts = Object.fromEntries(
      Object.entries(reader.intents).map(([id, usage]) => [
        id,
        usage.responses2xx + usage.responses304,
      ])
    );
    counts['report-story-variant'] = new Set(
      reports.map(row => row.jsonPayload.attemptId)
    ).size;
    await file.save(JSON.stringify(counts), {
      preconditionOpts: { ifGenerationMatch: 0 },
    });
  }
}

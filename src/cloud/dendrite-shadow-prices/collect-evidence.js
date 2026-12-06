import { summarizeWritingObservations } from './writing-observations.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { summarizeReaderObservations } from '../../core/cloud/dendrite-shadow-prices/reader-observations.js';

const dayMs = 86_400_000;
const rowLimit = 10_000;
const sql = readFileSync(
  new URL('./billing-usage.sql', import.meta.url),
  'utf8'
);
const logFields =
  'nextPageToken,entries(timestamp,insertId,logName,httpRequest(requestMethod,requestUrl,status,responseSize,cacheLookup,cacheFillBytes),jsonPayload)';

async function readBilling(client, project, table, day, cutoff) {
  const parameters = [
    ['usage_project', 'STRING', project],
    ['usage_day', 'DATE', day],
    ['export_cutoff', 'TIMESTAMP', cutoff],
    ['resource_name', 'STRING', ''],
  ];
  const { data } = await client.request({
    url: `https://bigquery.googleapis.com/bigquery/v2/projects/${project}/queries`,
    method: 'POST',
    data: {
      query: sql.replace('__BILLING_TABLE__', table),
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

async function readReader(client, project, day, cutoff) {
  const dayEnd = new Date(Date.parse(day) + dayMs).toISOString();
  const filter = [
    'resource.type="http_load_balancer"',
    'resource.labels.url_map_name="prod-dendrite-url-map"',
    '(httpRequest.requestMethod="GET" OR httpRequest.cacheLookup=true OR jsonPayload.parentInsertId:*)',
    `timestamp>="${day}T00:00:00Z"`,
    `timestamp<"${dayEnd}"`,
    `receiveTimestamp<"${cutoff}"`,
  ].join(' AND ');
  const entries = await readLogs(client, project, filter, logFields);
  return summarizeReaderObservations(entries, day);
}

async function readWriting(client, project, day, cutoff) {
  const filter = [
    'resource.type="cloud_function"',
    'resource.labels.function_name=~"^prod-"',
    'jsonPayload.event="dendrite.intent.observation"',
    '(jsonPayload.intentId="start-story" OR jsonPayload.intentId="write-story-page")',
    `timestamp>="${day}T00:00:00Z"`,
    `timestamp<"${cutoff}"`,
    `receiveTimestamp<"${cutoff}"`,
  ].join(' AND ');
  const entries = await readLogs(
    client,
    project,
    filter,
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

async function readLogs(client, project, filter, fields) {
  const entries = [];
  let pageToken;
  for (let page = 0; page < 100; page++) {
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

export async function collectCdnEvidence(
  client,
  config,
  scheduledAt,
  valuationDate
) {
  const { project, table, sourceCommit } = config;
  if (
    !/^[a-z][a-z0-9-]+$/.test(project) ||
    !/^[a-z][a-z0-9-]+\.[a-zA-Z0-9_]+\.gcp_billing_export_resource_v1_[a-zA-Z0-9_]+$/.test(
      table
    ) ||
    !/^[a-f0-9]{40}$/.test(sourceCommit)
  ) {
    throw new TypeError(
      'Expected configured project, billing table and release SHA'
    );
  }
  const cutoff = new Date(scheduledAt).toISOString();
  const midnight = Date.parse(cutoff.slice(0, 10));
  const observationDate = new Date(midnight - 2 * dayMs)
    .toISOString()
    .slice(0, 10);
  const [billing, reader, writing] = await Promise.all([
    readBilling(client, project, table, observationDate, cutoff),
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
      billingQuerySha256: createHash('sha256').update(sql).digest('hex'),
      billing,
      reader,
      writing,
    })
  );
}

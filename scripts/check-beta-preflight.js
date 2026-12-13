import { projection, verifyUsageOff } from './beta-usage-check.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hasFreshAudit } from '../src/core/cloud/billing/purchase-control.js';

// Never forward arguments to the catalog tool, which also supports writes.
assert.equal(process.argv.length, 2, 'The preflight accepts no arguments');
execFileSync(process.execPath, [
  fileURLToPath(new URL('./prepare-beta-catalog.js', import.meta.url)),
], { stdio: 'inherit' });

verifyUsageOff(JSON.parse(execFileSync('gcloud', [
  'functions', 'list', '--project=irien-465710', '--filter=name:prod-', '--format=' + projection,
], { encoding: 'utf8' })));
console.log('Verified seven active handlers and usage charging off.');

const token = execFileSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8' }).trim();
const root = 'https://firestore.googleapis.com/v1/projects/irien-465710/databases/production-restore-2026-07-01-08-59/documents/billing-controls/';
async function readControl(name, fields) {
  const url = new URL(name, root);
  for (const field of fields) url.searchParams.append('mask.fieldPaths', field);
  return fetch(url, {
    headers: { Authorization: 'Bearer ' + token },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
}

const audit = await readControl('audit', ['checkedAt', 'discrepancies', 'confirmed', 'grossCents']);
assert.equal(audit.status, 200, 'Could not read the audit report');
const { fields } = await audit.json();
const checkedAt = Number(fields.checkedAt?.integerValue);
assert.ok(hasFreshAudit({
  readTime: { toMillis: () => Date.parse(audit.headers.get('date')) },
  data: () => ({ checkedAt }),
}), 'Missing, stale or future audit timestamp');
assert.equal(fields.discrepancies?.integerValue, '0', 'Audit must be clean');
assert.equal(fields.confirmed?.booleanValue, false, 'Check the incident status');
const gross = Number(fields.grossCents?.integerValue);
assert.ok(Number.isSafeInteger(gross) && gross >= 0 && gross < 100000,
  'Check cumulative gross and professional review milestone');
const stop = await readControl('suspension', ['confirmed']);
assert.equal(stop.status, 404, 'Suspension present or unable to verify its absence');
console.log('Clean audit at', new Date(checkedAt).toISOString(), 'and no suspension. Billing remains off.');

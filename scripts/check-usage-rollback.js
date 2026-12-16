import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { projection, verifyUsageOff } from './beta-usage-check.js';

const { ENVIRONMENT, GOOGLE_PROJECT, REGION } = process.env;
assert.match(ENVIRONMENT, /^t-[a-f0-9]{8}$/);
const rows = JSON.parse(
  execFileSync(
    'gcloud',
    [
      'functions',
      'list',
      '--project=' + GOOGLE_PROJECT,
      '--filter=name:' + ENVIRONMENT + '-',
      '--format=' + projection,
    ],
    { encoding: 'utf8' }
  )
);
const prefix = ENVIRONMENT + '-';
const functions = rows.filter(row =>
  row.name.split('/').pop().startsWith(prefix)
);
verifyUsageOff(
  functions.map(row => ({
    ...row,
    name: 'prod-' + row.name.split('/').pop().slice(prefix.length),
  }))
);
const url = `https://${REGION}-${GOOGLE_PROJECT}.cloudfunctions.net/${prefix}billing-packages?overview=1`;
const response = await fetch(url, { redirect: 'error' });
assert.equal(response.status, 200);
const { packages, summary } = await response.json();
assert.ok(packages.length > 0);
assert.equal(summary.enabled, false);
console.log(
  'Nine handlers active with usage off. Offers available without a charge key.'
);

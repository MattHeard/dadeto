import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { calculatePackageCredits } from '../src/core/cloud/billing/pricing-core.js';

const project = 'irien-465710';
const database = 'production-restore-2026-07-01-08-59';
const root = `projects/${project}/databases/${database}/documents`;
const api = 'https://firestore.googleapis.com/v1/' + root;
const catalog = JSON.parse(readFileSync(new URL('../docs/beta-purchase-catalog.json', import.meta.url)));
const offer = catalog.packages['usd-10'];
const snapshot = catalog.snapshots['beta-usd-2026-12-12'];
assert.equal(offer.amountUsdMinor, 1000);
assert.equal(calculatePackageCredits(offer.amountUsdMinor, snapshot), 10000000);
const documents = {
  'billing-controls/purchases': { enabled: false },
  'billing-packages/usd-10': offer,
  ['billing-pricing-snapshots/' + snapshot.snapshotId]: snapshot,
};
function gcloud(...args) {
  return execFileSync('gcloud', args, {encoding: 'utf8'}).trim();
}
for (const name of ['prod-create-checkout-session', 'prod-billing-packages']) {
  const values = gcloud('functions', 'describe', name, '--gen2', '--region=europe-west1',
    '--project=' + project, '--format=value(serviceConfig.environmentVariables.BILLING_ENABLED,serviceConfig.environmentVariables.DATABASE_ID)');
  assert.deepEqual(values.split(/\s+/), ['false', database]);
}
const headers = {Authorization: 'Bearer ' + gcloud('auth','print-access-token'), 'Content-Type':'application/json'};
function fields(record) {
  return Object.fromEntries(Object.entries(record).map(([key,value]) => {
    if (typeof value === 'string') return [key,{stringValue:value}];
    if (typeof value === 'boolean') return [key,{booleanValue:value}];
    if (Number.isSafeInteger(value)) return [key,{integerValue:String(value)}];
    assert.deepEqual(value,{});
    return [key,{mapValue:{}}];
  }));
}
const writes = Object.entries(documents).map(([path,data])=>({
  update:{name:root+'/'+path,fields:fields(data)},currentDocument:{exists:false}
}));
if (process.argv[2] === '--create-disabled') {
  for (const collection of ['billing-packages','billing-pricing-snapshots']) {
    const response=await fetch(api+'/'+collection+'?pageSize=1&mask.fieldPaths=active',{headers});
    assert.equal(response.status,200);
    assert.equal((await response.json()).documents?.length ?? 0,0);
  }
  const result=await fetch(api+':commit',{method:'POST',headers,body:JSON.stringify({writes})});
  assert.equal(result.status,200,'Create-only catalog commit returned HTTP '+result.status);
}
for (const {update} of writes) {
  const response=await fetch('https://firestore.googleapis.com/v1/'+update.name,{headers});
  assert.equal(response.status,200,'Catalog read returned HTTP '+response.status);
  const actual=(await response.json()).fields;
  assert.ok(JSON.stringify(Object.keys(actual).sort())===JSON.stringify(Object.keys(update.fields).sort()));
  for (const key of Object.keys(actual)) assert.ok(JSON.stringify(actual[key])===JSON.stringify(update.fields[key]),'Catalog field mismatch: '+key);
}
console.log('Verified USD 10 for 10000000 credits and production purchases disabled.');

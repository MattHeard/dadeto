import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const project = 'projects/irien-465710';
const database = 'production-restore-2026-07-01-08-59';
const path = '/releases/cloud.firestore/' + database;
const attachmentPoint = 'firestore.googleapis.com/projects/848377461162/databases/' + database;
const content = readFileSync('infra/rules/production.rules', 'utf8');
assert.equal(createHash('sha256').update(content).digest('hex'),
  '7bff2de50c73415a3b12a6783f42ff621b1b04803ffc4e2634e6ba68e5d655f9');
const token = execFileSync('gcloud', ['auth', 'print-access-token'], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
}).trim();

async function api(resource, payload) {
  const response = await fetch('https://firebaserules.googleapis.com/v1/' + resource, {
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    redirect: 'error', signal: AbortSignal.timeout(20000),
    method: payload ? 'POST' : 'GET', body: JSON.stringify(payload),
  });
  assert.ok(response.ok, 'Firebase Rules HTTP ' + response.status + ' on ' + resource);
  return response.json();
}

async function currentRelease() {
  let cursor = '';
  do {
    const page = await api(project + '/releases?pageSize=100&pageToken=' + encodeURIComponent(cursor));
    const release = page.releases?.find(item => item.name.endsWith(path));
    if (release) return release;
    cursor = page.nextPageToken;
  } while (cursor);
  return null;
}

async function verify(name) {
  assert.match(name, /^projects\/(irien-465710|848377461162)\/rulesets\/[a-zA-Z0-9-]+$/);
  const { source, attachmentPoint: target } = await api(name);
  assert.equal(target, attachmentPoint);
  assert.ok(source.files.length === 1 && source.files[0].content === content,
    'Rules differ from the approved production policy. Stopping.');
}

const existing = await currentRelease();
if (existing) {
  await verify(existing.rulesetName);
  console.log('Existing production release matches. No changes.');
} else {
  const ruleset = await api(project + '/rulesets', {
    source: { files: [{ name: 'firestore.rules', content }] },
    attachmentPoint,
  });
  await verify(ruleset.name);
  // Create only. A concurrent release must cause a conflict, never an overwrite.
  const release = await api(project + '/releases', {
    name: project + path, rulesetName: ruleset.name,
  });
  assert.ok(release.name.endsWith(path));
  assert.equal((await currentRelease())?.rulesetName, ruleset.name);
  console.log('Verified production release', release.name, ruleset.name);
}

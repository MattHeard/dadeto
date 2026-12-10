import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';

const { ENVIRONMENT, GOOGLE_PROJECT, GOOGLE_OAUTH_ACCESS_TOKEN } = process.env;
assert.match(ENVIRONMENT, /^t-[a-f0-9]{8}$/);
assert.ok(GOOGLE_PROJECT && GOOGLE_OAUTH_ACCESS_TOKEN);
const base = `https://firestore.googleapis.com/v1/projects/${GOOGLE_PROJECT}/databases/${ENVIRONMENT}/documents`;
const uid = 'dadeto-gcp-test-real-stripe';
const hash = data =>
  createHash('sha256').update(JSON.stringify(data)).digest('hex');

async function readAttempt(id) {
  const response = await fetch(`${base}/dendrite-funded-usage/${id}`, {
    headers: { Authorization: `Bearer ${GOOGLE_OAUTH_ACCESS_TOKEN}` },
  });
  if (response.status === 404) return null;
  assert.ok(
    response.ok,
    `Could not read the funding decision (HTTP ${response.status})`
  );
  return (await response.json()).fields;
}

const freeId = hash([
  'access-author-profile',
  uid,
  'stripe-funded-free-profile',
]);
assert.equal(
  await readAttempt(freeId),
  null,
  'Free profile lookup left a funding entry'
);

const pageId = hash([uid, 'aa70b70f-dcce-4a14-9f4d-ee62f9a43c45']);
let decision;
for (let retry = 0; retry < 30; retry++) {
  decision = await readAttempt(pageId);
  if (decision?.status?.stringValue === 'settled') break;
  await setTimeout(2000);
}
assert.equal(decision?.status?.stringValue, 'settled');
assert.equal(decision.operationId.stringValue, 'write-story-page');
assert.equal(
  decision.allocation.mapValue.fields.paidCredits.integerValue,
  '400'
);
assert.equal(decision.quote.mapValue.fields.priceCredits.integerValue, '400');
console.log(
  'Verified a settled 400-credit page charge and no funding entry for the free profile lookup.'
);

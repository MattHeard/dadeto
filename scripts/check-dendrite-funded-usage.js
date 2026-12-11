import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';

const { ENVIRONMENT, GOOGLE_PROJECT, GOOGLE_OAUTH_ACCESS_TOKEN, REGION } =
  process.env;
assert.match(ENVIRONMENT, /^t-[a-f0-9]{8}$/);
assert.ok(GOOGLE_PROJECT && GOOGLE_OAUTH_ACCESS_TOKEN && REGION);
const base = `https://firestore.googleapis.com/v1/projects/${GOOGLE_PROJECT}/databases/${ENVIRONMENT}/documents`;
const uid = 'dadeto-gcp-test-real-stripe';
const hash = data =>
  createHash('sha256').update(JSON.stringify(data)).digest('hex');

async function readDocument(path) {
  const response = await fetch(`${base}/${path}`, {
    headers: { Authorization: `Bearer ${GOOGLE_OAUTH_ACCESS_TOKEN}` },
  });
  if (response.status === 404) return null;
  assert.ok(
    response.ok,
    `Could not read the fixture document (HTTP ${response.status})`
  );
  return (await response.json()).fields;
}

const freeId = hash([
  'access-author-profile',
  uid,
  'stripe-funded-free-profile',
]);
assert.equal(
  await readDocument(`dendrite-funded-usage/${freeId}`),
  null,
  'Free profile lookup left a funding entry'
);

const pageId = hash([uid, 'aa70b70f-dcce-4a14-9f4d-ee62f9a43c45']);
let decision;
for (let retry = 0; retry < 30; retry++) {
  decision = await readDocument(`dendrite-funded-usage/${pageId}`);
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

const day = decision.day.stringValue;
assert.equal(new Date().toISOString().slice(0, 10), day);
const exhausted = await fetch(
  `${base}/marketing-fund-days/${day}?updateMask.fieldPaths=anonymous`,
  {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${GOOGLE_OAUTH_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: { anonymous: { integerValue: '0' } } }),
  }
);
assert.ok(
  exhausted.ok,
  `Could not exhaust the fixture pool (HTTP ${exhausted.status})`
);

const submissionKey = '892d540b-a332-4e31-bd8a-f48473bf5c4d';
const endpoint = `https://${REGION}-${GOOGLE_PROJECT}.cloudfunctions.net/${ENVIRONMENT}-submit-new-page`;
const submitWithoutFunding = () =>
  fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      submissionKey,
      page: '1',
      content: 'This unfunded submission must be declined',
      author: 'GCP Stripe test',
    }),
  });
for (const attempt of [
  await submitWithoutFunding(),
  await submitWithoutFunding(),
]) {
  assert.equal(attempt.status, 402);
  assert.deepEqual(await attempt.json(), { error: 'insufficient_funds' });
}
const deniedId = hash([null, submissionKey]);
const denied = await readDocument(`dendrite-funded-usage/${deniedId}`);
assert.equal(denied?.status?.stringValue, 'insufficient');
assert.equal(await readDocument(`pageFormSubmissions/${deniedId}`), null);
console.log(
  'Verified that exhausted funding declines the request and its retry before queueing work.'
);

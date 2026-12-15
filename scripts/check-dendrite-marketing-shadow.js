import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ADMIN_UID } from '../src/core/commonCore.js';
import { setTimeout } from 'node:timers/promises';

const { ENVIRONMENT, GOOGLE_PROJECT, REGION, GOOGLE_OAUTH_ACCESS_TOKEN } =
  process.env;
assert.match(ENVIRONMENT, /^t-[a-f0-9]{8}$/);
const base = `https://firestore.googleapis.com/v1/projects/${GOOGLE_PROJECT}/databases/${ENVIRONMENT}/documents`;
const endpoint = `https://${REGION}-${GOOGLE_PROJECT}.cloudfunctions.net/${ENVIRONMENT}-submit-new-page`;
const seed = JSON.parse(await readFile('/tmp/e2e-seed.json', 'utf8'));

async function getDocument(path) {
  const response = await fetch(`${base}/${path}`, {
    headers: { Authorization: `Bearer ${GOOGLE_OAUTH_ACCESS_TOKEN}` },
  });
  if (response.status === 404) return null;
  assert.ok(response.ok, `Firestore document read failed (${response.status})`);
  return (await response.json()).fields;
}

async function submitPage(tier, token) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({
      page: '1',
      content: `Marketing shadow fixture for ${tier}`,
      author: 'GCP test',
    }),
  });
  assert.equal(response.status, 201);
  return (await response.json()).id;
}

async function settledAttempt(id) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const fields = await getDocument(`marketing-shadow-attempts/${id}`);
    if (fields?.status?.stringValue === 'settled') return fields;
    await setTimeout(2000);
  }
  assert.fail('Timed out waiting for page funding settlement');
}

async function stripeFixture(path, fields) {
  const { key } = JSON.parse(
    await readFile(
      join(process.env.RUNNER_TEMP, 'dadeto-real-stripe-registration.json'),
      'utf8'
    )
  );
  assert.match(key, /^(sk|rk)_test_/);
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: new URLSearchParams(fields),
  });
  assert.ok(response.ok, `Stripe sandbox fixture failed (${response.status})`);
  return response.json();
}

async function writeFixture(path, fields) {
  const response = await fetch(`${base}/${path}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${GOOGLE_OAUTH_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  });
  assert.ok(response.ok, `Firestore fixture write failed (${response.status})`);
}

async function checkPage(tier, token, initial, paid, subsidy) {
  const id = await submitPage(tier, token);
  const fields = await settledAttempt(id);
  assert.equal(fields.tier.stringValue, tier);
  const allocation = fields.allocation.mapValue.fields;
  assert.equal(Number(allocation.paidCredits.integerValue), paid);
  assert.equal(
    Number(allocation.subsidies.mapValue.fields[tier].integerValue),
    subsidy
  );
  const day = fields.day.stringValue;
  assert.match(
    fields.quote.mapValue.fields.snapshotId.stringValue,
    new RegExp(`^${day}:[a-f0-9]{64}$`)
  );
  const balance = await getDocument(`marketing-shadow-days/${day}`);
  assert.equal(Number(balance[tier].integerValue), initial - subsidy);
  console.log(
    `Verified ${tier} page write settled with ${paid} paid and ${subsidy} subsidy credits on ${day}.`
  );
}

await checkPage('anonymous', undefined, 3_000_000, 0, 400);
await checkPage('registered', seed.idToken, 4_000_000, 0, 400);

const customer = await stripeFixture('customers', {
  description: 'Dendrite shadow fixture',
});
assert.equal(customer.livemode, false);
await stripeFixture('payment_methods/pm_card_visa/attach', {
  customer: customer.id,
});
const balanceId = 'marketing-shadow-paid-fixture';
await writeFixture(`billing-customers/${ADMIN_UID}`, {
  uid: { stringValue: ADMIN_UID },
  stripeCustomerId: { stringValue: customer.id },
  apiKeyUuid: { stringValue: balanceId },
});
await writeFixture(`api-key-credit/${balanceId}`, {
  credit: { integerValue: '200' },
});
await checkPage('paymentMethod', seed.idToken, 3_000_000, 200, 200);
assert.equal(
  (await getDocument(`api-key-credit/${balanceId}`)).credit.integerValue,
  '200'
);

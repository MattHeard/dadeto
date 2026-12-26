import { verifyFundingBoundaries } from './verify-funding-boundaries.js';
import { verifyBetaAudit } from './check-beta-audit.js';
import { createBetaPurchaseWriter } from '../src/core/cloud/billing/beta-purchase-budget.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { setTimeout } from 'node:timers/promises';
import { createDendriteUsageFunding } from '../src/core/cloud/billing/dendrite-usage-funding.js';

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

const profileId = hash([
  'access-author-profile',
  uid,
  'stripe-funded-paid-profile',
]);
const profile = await waitForAttempt(profileId, 'settled');
function assertPoolCharge(attempt, price) {
  const allocation = attempt.allocation.mapValue.fields;
  assert.equal(allocation.paidCredits.integerValue, '0');
  assert.equal(allocation.subsidies.mapValue.fields.paymentMethod.integerValue, price);
}
assertPoolCharge(profile, '46');

const pageId = hash([uid, 'aa70b70f-dcce-4a14-9f4d-ee62f9a43c45']);
async function waitForAttempt(id, expectedStatus) {
  let decision;
  for (let retry = 0; retry < 30; retry++) {
    decision = await readDocument(`dendrite-funded-usage/${id}`);
    if (decision?.status?.stringValue === expectedStatus) return decision;
    await setTimeout(2000);
  }
  assert.fail(
    `Expected ${expectedStatus}, found ${decision?.status?.stringValue}`
  );
}

const decision = await waitForAttempt(pageId, 'settled');
assert.equal(decision.operationId.stringValue, 'write-story-page');
assertPoolCharge(decision, '400');
assert.equal(decision.quote.mapValue.fields.priceCredits.integerValue, '400');
console.log(
  'Verified a settled 400-credit page charge and a 46-credit profile lookup.'
);

const day = decision.day.stringValue;
assert.equal(new Date().toISOString().slice(0, 10), day);
const storyKey = 'fc22a69e-9dc0-4715-a707-0b22f0dbfebd';
const storyEndpoint = `https://${REGION}-${GOOGLE_PROJECT}.cloudfunctions.net/${ENVIRONMENT}-submit-new-story`;
const story = await fetch(storyEndpoint, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    submissionKey: storyKey,
    title: 'Funded story fixture',
    content: 'The worker must publish this story and settle its reservation.',
    author: 'GCP Stripe test',
  }),
});
assert.equal(story.status, 201);
const storyId = hash(['start-story', null, storyKey]);
assert.equal((await story.json()).id, storyId);
const storyDecision = await waitForAttempt(storyId, 'settled');
assert.equal(storyDecision.operationId.stringValue, 'start-story');
assert.equal(
  storyDecision.allocation.mapValue.fields.subsidies.mapValue.fields.anonymous
    .integerValue,
  '400'
);
assert.ok(
  await readDocument(`stories/${storyId}`),
  'Funded story was not published'
);
console.log(
  'Verified that starting a story publishes and settles the quoted subsidy.'
);

const reporterIdentity = 'gcp-test-funded-report';
const variant = `fixture-variant-${storyId}`;
const reportEndpoint = `https://${REGION}-${GOOGLE_PROJECT}.cloudfunctions.net/${ENVIRONMENT}-report-for-moderation`;
const submitReport = () =>
  fetch(reportEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reporterIdentity, variant }),
  });
assert.equal((await submitReport()).status, 201);
assert.equal((await submitReport()).status, 409);
const reportId = hash([
  'report-story-variant',
  'anonymous',
  reporterIdentity,
  variant,
]);
const reportDecision = await waitForAttempt(reportId, 'settled');
assert.equal(
  reportDecision.allocation.mapValue.fields.subsidies.mapValue.fields.anonymous
    .integerValue,
  '400'
);
assert.ok(
  await readDocument(`moderationReports/${reportId}`),
  'Funded report was not written'
);
console.log(
  'Verified that a report settles once and a duplicate returns HTTP 409.'
);

const packageKey = '1cae1232-c848-408d-80ce-5337c6077bc1';
const packageId = hash(['view-credit-packages', '', packageKey]);
const offerDecision = await waitForAttempt(packageId, 'settled');
assert.equal(
  offerDecision.allocation.mapValue.fields.subsidies.mapValue.fields.anonymous
    .integerValue,
  '400'
);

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

const runtimeRequire = createRequire(
  new URL('../src/cloud/runtime-deps/package.json', import.meta.url)
);
const { Firestore } = runtimeRequire('@google-cloud/firestore');
const db = new Firestore({
  projectId: GOOGLE_PROJECT,
  databaseId: ENVIRONMENT,
});
try {
  const statusReads = await db
    .collection('dendrite-funded-usage')
    .where('operationId', '==', 'check-credit-purchase')
    .get();
  assert.ok(statusReads.docs.some(row =>
    row.get('status') === 'settled' && row.get('allocation.paidCredits') === 0 &&
    row.get('allocation.subsidies.paymentMethod') === 14
  ), 'Expected a positive-balance pool purchase status read');
  await verifyFundingBoundaries(db, day);
  // Playwright approves the seeded contribution and obtains its replacement.
  for (const [operationId, expected] of [
    ['submit-moderation-rating', 1],
    ['request-moderation-assignment', 1],
    ['open-moderation-review', 2],
  ]) {
    const attempts = await db
      .collection('dendrite-funded-usage')
      .where('operationId', '==', operationId)
      .get();
    assert.equal(attempts.size, expected, operationId);
    for (const attempt of attempts.docs) {
      assert.equal(attempt.get('status'), 'settled');
      assert.equal(attempt.get('quote.priceCredits'), 400);
      assert.equal(attempt.get('allocation.subsidies.registered'), 400);
      assert.equal(
        attempt.get('quote.snapshotId'),
        decision.quote.mapValue.fields.snapshotId.stringValue
      );
      if (operationId === 'submit-moderation-rating') {
        assert.ok(await readDocument(`moderationRatings/${attempt.id}`));
      }
    }
    console.log(`Verified ${expected} settled subsidies for ${operationId}.`);
  }

  const accountId = 'gcp-test-funded-worker-release';
  const failedId = hash([accountId, 'fixture']);
  const balance = db.doc(`api-key-credit/${accountId}`);
  const lot = balance.collection('lots').doc('fixture-purchase');
  const batch = db.batch();
  batch.update(db.doc('marketing-fund-days/' + day), { paymentMethod: 0 });
  batch.create(balance, { credit: 400 });
  batch.create(lot, {
    purchaseId: 'fixture-purchase',
    issuedCredits: 400,
    remainingCredits: 400,
    createdAt: new Date(),
    refundable: true,
  });
  await batch.commit();
  const submission = db.doc(`pageFormSubmissions/${failedId}`);
  const funding = createDendriteUsageFunding(db);
  const reserved = await funding.reserve(
    failedId,
    {
      accountId,
      billingUuid: accountId,
      tier: 'registered',
      day,
      operationId: 'write-story-page',
      quote: {
        snapshotId: decision.quote.mapValue.fields.snapshotId.stringValue,
        priceCredits: 400,
        costCredits: 100,
      },
    },
    tx => {
      // Omit both targets so the real worker records a definitive rejection.
      tx.create(submission, { fundedUsageAttemptId: failedId });
    }
  );
  assert.equal(reserved.allocation.paidCredits, 400);
  await waitForAttempt(failedId, 'released');
  const completed = await submission.get();
  assert.equal(completed.get('fundedUsageOutcome'), 'released');
  assert.equal((await balance.get()).get('credit'), 400);
  assert.equal((await lot.get()).get('remainingCredits'), 400);
  console.log(
    'Verified that a definitive worker failure restores the entire credit debit.'
  );

  await verifyBetaAudit(db, runtimeRequire);
  const budget = db.doc('billing-budgets/checkout');
  const heldIds = (await budget.get()).get('ids');
  assert.equal(heldIds.length, 2, 'Expected canceled and refunded checkouts');
  const reserve = createBetaPurchaseWriter(db, false);
  const contenders = await Promise.allSettled(
    Array.from({ length: 5 }, (_, index) =>
      reserve({}, {
        purchaseId: 'budget-test-' + index,
        uid: 'budget-user-' + index,
        amountUsdMinor: 1000,
        currency: 'usd',
        creditsIssued: 10000000,
      })
    )
  );
  for (const result of contenders) {
    if (result.status === 'rejected') assert.equal(result.reason.code, 'purchase_limit');
  }
  assert.equal(contenders.filter(result => result.status === 'fulfilled').length, 3);
  assert.equal((await budget.get()).get('ids').length, 5);
  console.log('Verified shared checkout capacity under concurrent Firestore transactions.');
} finally {
  await db.terminate();
}

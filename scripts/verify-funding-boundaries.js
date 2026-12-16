import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDendriteUsageFunding } from '../src/core/cloud/billing/dendrite-usage-funding.js';

export async function verifyFundingBoundaries(db, day) {
  const { ENVIRONMENT, GOOGLE_PROJECT, REGION } = process.env;
  assert.match(ENVIRONMENT, /^t-[a-f0-9]{8}$/);
  assert.equal(db.databaseId, ENVIRONMENT);
  const base = `https://${REGION}-${GOOGLE_PROJECT}.cloudfunctions.net/${ENVIRONMENT}-billing-`;
  const { idToken } = JSON.parse(await readFile('/tmp/e2e-seed.json', 'utf8'));
  const pool = db.doc('marketing-fund-days/' + day);
  await pool.update({ registered: 0 });
  for (const route of [
    'packages',
    'purchase-status?session_id=cs_test_missing_fixture',
  ]) {
    const headers = {
      'Idempotency-Key': randomUUID(),
      Authorization: 'Bearer ' + idToken,
    };
    for (let i = 0; i < 2; i++) {
      const result = await fetch(base + route, { headers, redirect: 'error' });
      assert.equal(result.status, 402, route);
      assert.equal((await result.json()).error, 'insufficient_funds');
    }
  }
  const next = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
  const funding = createDendriteUsageFunding(db);
  const reserve = date =>
    funding.reserve(
      randomUUID(),
      {
        day: date,
        operationId: 'view-credit-packages',
        accountId: 'anonymous',
        tier: 'anonymous',
        quote: {
          snapshotId: date + ':fixture',
          priceCredits: 14,
          costCredits: 2,
        },
      },
      () => {}
    );
  assert.equal((await reserve(day)).status, 'insufficient');
  const renewed = await reserve(next);
  assert.equal(renewed.allocation.subsidies.anonymous, 14);
  assert.equal((await pool.get()).get('anonymous'), 0);
  assert.equal(
    (await db.doc('marketing-fund-days/' + next).get()).get('anonymous'),
    2999986
  );
  console.log(
    'Verified both 402 retries and a fresh UTC day in the sandbox ledger.'
  );
}

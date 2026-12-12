import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createAuditHandler } from '../src/cloud/billing/reconciliation.js';
import { createPurchaseControl } from '../src/core/cloud/billing/purchase-control.js';

export async function verifyBetaAudit(db, runtimeRequire) {
  const { ENVIRONMENT, RUNNER_TEMP } = process.env;
  assert.match(ENVIRONMENT, /^t-[a-f0-9]{8}$/);
  assert.equal(db.databaseId, ENVIRONMENT);
  const key = await readFile(join(RUNNER_TEMP, 'dadeto-real-stripe-key'), 'utf8');
  if (!key.startsWith('sk_test_')) throw new Error('Sandbox required.');
  const Stripe = runtimeRequire('stripe');
  const audit = createAuditHandler(db, new Stripe(key));
  const controls = db.collection('billing-controls');
  const approval = controls.doc('purchases');
  const report = controls.doc('audit');
  const suspension = controls.doc('suspension');
  const allowed = createPurchaseControl(db, { BILLING_ENABLED: 'true', DENDRITE_ENVIRONMENT: 'prod' });
  const run = async () => {
    let code;
    await audit({}, { status: value => { code = value; return { end() {} }; } });
    assert.equal(code, 200);
    return (await report.get()).data();
  };
  const clean = await run();
  assert.equal(clean.grossCents, 1000);
  assert.equal(clean.discrepancies, 0);
  assert.equal(await allowed(), false);
  await approval.create({ enabled: true });
  assert.equal(await allowed(), true);
  const account = db.doc('api-key-credit/c80f1641-8d33-4930-bdc7-f5a73f1bdf39');
  assert.equal((await account.get()).get('credit'), 0);
  await account.update({ credit: 1 });
  try {
    const incident = await run();
    assert.ok(incident.discrepancies > 0);
    assert.equal(incident.confirmed, false);
    await report.update({ firstSeen: Object.fromEntries(Object.entries(incident.firstSeen).map(([hash, time]) => [hash, time - 901000])) });
    assert.equal((await run()).confirmed, true);
    assert.equal(await allowed(), false);
  } finally {
    await account.update({ credit: 0 });
  }
  assert.equal((await run()).discrepancies, 0);
  assert.equal(await allowed(), false);
  await suspension.delete();
  assert.equal(await allowed(), true);
  await approval.update({ enabled: false });
  assert.equal(await allowed(), false);
  console.log('Verified sandbox reconciliation, suspension, recovery and operator shutdown.');
}

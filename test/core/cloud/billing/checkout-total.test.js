import {
  checkoutTotal,
  grossRefund,
} from '../../../../src/core/cloud/billing/checkout-total.js';
import { createBillingRuntime } from '../../../../src/core/cloud/billing/billing-runtime-core.js';
import { compareBetaPayments } from '../../../../src/core/cloud/billing/beta-audit.js';
import { readAuditInputs } from '../../../../src/cloud/billing/reconciliation-inputs.js';
import { createFakeFirestore } from '../../../../src/core/local/gcp-simulator/fake-firestore.js';
import { createAllowEffects } from '../../../../src/cloud/allow-effects.js';

const purchaseId = 'purchase-vat';
const purchase = {
  purchaseId,
  apiKeyUuid: 'key',
  checkoutSessionId: 'cs',
  stripePaymentIntentId: 'pi',
  paidAt: 1,
  status: 'paid',
  amountUsdMinor: 1000,
  refundedUsdMinor: 0,
  creditsIssued: 10000000,
};
const metadata = {
  ['purchase_id']: purchaseId,
  ['api_key_uuid']: 'key',
  ['credit_amount']: '10000000',
  ['credit_package_id']: 'usd-10',
};
const session = {
  id: 'cs',
  metadata,
  currency: 'usd',
  ['payment_status']: 'paid',
  ['payment_intent']: 'pi',
  ['amount_subtotal']: 1000,
  ['amount_total']: 1190,
  ['total_details']: {
    ['amount_discount']: 0,
    ['amount_shipping']: 0,
    ['amount_tax']: 190,
  },
};
const charge = {
  metadata,
  status: 'succeeded',
  amount: 1190,
  currency: 'usd',
  ['payment_intent']: 'pi',
  ['amount_refunded']: 0,
};

/**
 * Store a completion received after credit issuance.
 * @param {object} db Test database.
 * @param {object} object Stripe session.
 * @param {string} [id] Provider event identifier.
 * @returns {Promise<void>} Completed write.
 */
async function record(db, object, id = 'checkout') {
  await db.doc(`payment-events/${id}`).set({
    purchaseId,
    status: 'ignored',
    verifiedEvent: { type: 'checkout.session.completed', data: { object } },
  });
}

/**
 * Seed a paid package at the beta rate.
 * @param {number} [remainingCredits] Unspent credits.
 * @returns {Promise<object>} Test database.
 */
async function setup(remainingCredits = 10000000) {
  const db = createFakeFirestore();
  await db.doc(`billing-purchases/${purchaseId}`).set(purchase);
  await db.doc('api-key-credit/key').set({ credit: remainingCredits });
  await db.doc(`api-key-credit/key/lots/${purchaseId}`).set({
    purchaseId,
    issuedCredits: 10000000,
    remainingCredits,
    refundable: true,
    createdAt: '2026-12-15T00:00:00Z',
  });
  await db
    .doc('api-key-credit/key/ledger/issue')
    .set({ purchaseId, type: 'credits_issued', amount: 10000000 });
  await db.doc('billing-pricing-snapshots/daily').set({
    snapshotId: 'daily',
    effectiveAt: '2026-12-15T00:00:00Z',
    packageCreditsPerUsd: 1000000,
    eurPerUsdMicros: 1000000,
    creditEurMicros: 1,
  });
  return db;
}

it('reconciles an ignored signed completion after payment intent issuance and still detects a wrong charge', async () => {
  const db = await setup();
  await db
    .doc('payment-events/intent')
    .set({ purchaseId, verifiedEvent: { type: 'payment_intent.succeeded' } });
  await record(db, session);
  const inputs = await readAuditInputs(db, {
    charges: { list: () => [charge] },
  });
  expect(compareBetaPayments(...inputs)).toEqual({
    grossCents: 1190,
    problems: [],
  });
  expect(inputs[1][0].amountUsdMinor).toBe(1000);
  expect(
    compareBetaPayments([{ ...charge, amount: 1191 }], inputs[1], inputs[2])
      .problems
  ).toContain(`payment:${purchaseId}`);
});

it.each([
  [10000000, 1190],
  [5000000, 595],
])('quotes tax on %i unused credits only', async (remaining, amount) => {
  const db = await setup(remaining);
  const runtime = createBillingRuntime(db, {
    billingEnabled: true,
    now: () => new Date('2026-12-15T14:00:00Z'),
    runBillingTransaction: (_, run) => db.runTransaction(run),
  });
  const request = () =>
    runtime.createRefundIntent(createAllowEffects(), {
      purchaseId,
      refundIntentId: 'refund',
    });
  expect(await request()).toMatchObject({
    status: 409,
    body: { error: 'checkout_total_unverified' },
  });
  await record(db, session);
  expect(await request()).toMatchObject({
    status: 201,
    body: {
      refundIntent: { amountUsdMinor: amount, creditsToReverse: remaining },
    },
  });
});

it('rejects mismatched evidence and preserves zero tax', async () => {
  const db = await setup();
  await db.doc('payment-events/unrelated').set({ purchaseId });
  await db
    .doc('payment-events/checkout')
    .set({ purchaseId, verifiedEvent: { type: 'checkout.session.completed' } });
  expect(await checkoutTotal(db, purchase)).toBeNull();
  for (const object of [
    undefined,
    {},
    { ...session, metadata: undefined },
    { ...session, ['payment_status']: 'unpaid' },
    { ...session, currency: 'eur' },
    { ...session, ['amount_subtotal']: 900 },
    {
      ...session,
      ['total_details']: { ...session.total_details, ['amount_shipping']: 1 },
    },
    {
      ...session,
      ['total_details']: { ...session.total_details, ['amount_tax']: 1.5 },
    },
    { ...session, metadata: {} },
    { ...session, ['total_details']: null },
    { ...session, ['amount_total']: 1191 },
    { ...session, ['payment_intent']: 'other' },
    {
      ...session,
      ['total_details']: { ...session.total_details, ['amount_tax']: -1 },
    },
  ]) {
    await record(db, object);
    expect(await checkoutTotal(db, purchase)).toBeNull();
  }
  await record(db, {
    ...session,
    ['amount_total']: 1000,
    ['total_details']: { ...session.total_details, ['amount_tax']: 0 },
  });
  expect(await checkoutTotal(db, purchase)).toBe(1000);
  await record(db, session, 'second');
  expect(await checkoutTotal(db, purchase)).toBeNull();
  expect(grossRefund(333, 1000, 1190)).toBe(396);
});

it('requires complete evidence alongside a sparse duplicate and rejects conflicting totals', async () => {
  const db = await setup();
  const replay = {
    id: 'cs',
    ['payment_status']: 'paid',
    metadata: { ['purchase_id']: purchaseId },
  };
  await record(db, replay, 'duplicate');
  expect(await checkoutTotal(db, purchase)).toBeNull();
  await record(db, session);
  await record(db, session, 'retry');
  expect(await checkoutTotal(db, purchase)).toBe(1190);
  await record(db, { ...replay, ['amount_total']: 1200 }, 'duplicate');
  expect(await checkoutTotal(db, purchase)).toBeNull();
  await record(db, replay, 'duplicate');
  await record(
    db,
    {
      ...session,
      ['amount_total']: 1200,
      ['total_details']: { ...session.total_details, ['amount_tax']: 200 },
    },
    'different'
  );
  expect(await checkoutTotal(db, purchase)).toBeNull();
});

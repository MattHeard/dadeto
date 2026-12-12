import {
  auditIncident,
  compareBetaPayments,
} from '../../../../src/core/cloud/billing/beta-audit.js';
const purchase = {
  purchaseId: 'purchase-a',
  apiKeyUuid: 'a',
  amountUsdMinor: 1000,
  refundedUsdMinor: 0,
  stripePaymentIntentId: 'pi',
  creditsIssued: 10,
  paidAt: 1,
};
const charge = {
  amount: 1000,
  ['amount_refunded']: 0,
  ['payment_intent']: 'pi',
  currency: 'usd',
  metadata: {
    ['purchase_id']: 'purchase-a',
    ['api_key_uuid']: 'a',
    ['credit_amount']: '10',
  },
};
const identity = {
  id: 'a',
  aggregateBalance: 10,
  lots: [{ remainingCredits: 10 }],
  ledgerEvents: [
    { type: 'credits_issued', purchaseId: 'purchase-a', amount: 10 },
  ],
};

it('compares Stripe identifiers, refund amounts, issuance, ledger and lots', () => {
  expect(compareBetaPayments([charge], [purchase], [identity])).toEqual({
    grossCents: 1000,
    problems: [],
  });
  const result = compareBetaPayments(
    [charge, charge],
    [purchase],
    [{ ...identity, ledgerEvents: [], lots: [] }]
  );
  expect(result.problems).toEqual([
    'duplicate:purchase-a',
    'issuance:purchase-a',
    'ledger_balance_mismatch:a',
    'lot_balance_mismatch:a',
  ]);
  expect(compareBetaPayments([charge], [], []).problems).toEqual([
    'missing-purchase:purchase-a',
  ]);
  expect(compareBetaPayments([], [purchase, {}], [identity]).problems).toEqual([
    'missing-payment:purchase-a',
  ]);
  expect(
    compareBetaPayments([charge], [purchase], [{ ...identity, id: 'b' }])
      .problems
  ).toEqual([]);
  expect(
    compareBetaPayments([charge], [{ ...purchase, paidAt: null }], [identity])
      .problems
  ).toEqual(['payment:purchase-a']);
});
it.each([
  { currency: 'eur' },
  { amount: 100 },
  { ['amount_refunded']: 1 },
  { ['payment_intent']: 'other' },
  { metadata: { ...charge.metadata, ['api_key_uuid']: 'wrong' } },
  { metadata: { ...charge.metadata, ['credit_amount']: '11' } },
])('detects changed provider values %j', delta => {
  expect(
    compareBetaPayments([{ ...charge, ...delta }], [purchase], []).problems
  ).toContain('payment:purchase-a');
});
it('requires a repeated mismatch after the grace period', () => {
  const last = auditIncident({}, ['a'], 0);
  expect(auditIncident(last, ['a'], 899999).confirmed).toBe(false);
  expect(auditIncident(last, ['a', 'b'], 900000).confirmed).toBe(true);
  const changed = auditIncident(last, ['b'], 900000);
  expect(changed.confirmed).toBe(false);
  expect(auditIncident(changed, ['a'], 910000).confirmed).toBe(false);
  expect(auditIncident(last, [], 900000).confirmed).toBe(false);
});

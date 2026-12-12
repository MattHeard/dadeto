import { jest } from '@jest/globals';
import { createAuditHandler } from '../../../src/cloud/billing/reconciliation.js';
import { createPurchaseControl } from '../../../src/core/cloud/billing/purchase-control.js';

it('suspends both new purchase paths on repeated missing payment and keeps the incident latched', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const docs = new Map([['purchases', { enabled: true }]]);
  const purchases = [
    { data: () => ({ purchaseId: 'purchase-a', apiKeyUuid: 'a', paidAt: 1 }) },
  ];
  let now = 0;
  const read = id => ({
    exists: docs.has(id),
    data: () => docs.get(id),
    readTime: { toMillis: () => now },
    docs: [],
  });
  const db = {
    collection: () => ({
      get: async () => ({ docs: purchases }),
      doc: id => ({ id, get: async () => read(id), collection: () => ({}) }),
    }),
    runTransaction: run =>
      run({
        get: async ref => read(ref.id),
        set: (ref, value) => docs.set(ref.id, value),
        create: (ref, value) => docs.set(ref.id, value),
      }),
  };
  const provider = {
    charges: {
      list: () => [{ status: 'failed' }, { status: 'succeeded', metadata: {} }],
    },
  };
  const response = { status: jest.fn().mockReturnThis(), end: jest.fn() };
  const audit = createAuditHandler(db, provider);
  const allowed = createPurchaseControl(db, {
    DENDRITE_ENVIRONMENT: 'prod',
    BILLING_ENABLED: 'true',
  });
  try {
    await audit({}, response);
    expect(await allowed()).toBe(true);
    now = 900000;
    await audit({}, response);
    expect(await allowed()).toBe(false);
    expect(docs.get('suspension').confirmed).toBe(true);
    await audit({}, response);
    purchases.pop();
    await audit({}, response);
    expect(docs.get('audit').discrepancies).toBe(0);
    expect(await allowed()).toBe(false);
    docs.delete('suspension');
    expect(await allowed()).toBe(true);
    provider.charges.list = () => [
      {
        status: 'succeeded',
        metadata: {
          ['purchase_id']: 'purchase-b',
          ['credit_package_id']: 'usd-10',
        },
        amount: 100000,
      },
    ];
    await audit({}, response);
    expect(await allowed()).toBe(false);
    expect(response.status).toHaveBeenLastCalledWith(200);
    provider.charges.list = () => {
      throw new Error('confidential');
    };
    await audit({}, response);
    expect(response.status).toHaveBeenLastCalledWith(503);
    expect(JSON.stringify(log.mock.calls)).not.toContain('confidential');
  } finally {
    log.mockRestore();
  }
});

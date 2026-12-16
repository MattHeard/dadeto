import { readMarketingAccount } from '../../../src/cloud/submit-new-page/marketing-account.js';
import { createFakeFirestore } from '../../../src/core/local/gcp-simulator/fake-firestore.js';

it('qualifies a positive balance without Stripe and drops eligibility at zero', async () => {
  const db = createFakeFirestore();
  const customer = db.doc('billing-customers/user');
  const balance = db.doc('api-key-credit/key');
  await customer.set({ apiKeyUuid: 'key' });
  await balance.set({ credit: 1 });
  expect(await readMarketingAccount(db, 'user')).toMatchObject({
    tier: 'paymentMethod',
    paidBalance: 1,
  });
  await balance.set({ credit: 0 });
  expect(await readMarketingAccount(db, 'user')).toMatchObject({
    tier: 'registered',
    paidBalance: 0,
  });
});

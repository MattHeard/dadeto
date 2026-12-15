import { checkoutTotal } from '../../core/cloud/billing/checkout-total.js';

/** Read provider data and consistent ledger projections for beta customers.
 * @param {any} db Firestore client.
 * @param {any} stripe Stripe client.
 */
export async function readAuditInputs(db, stripe) {
  const charges = [];
  for await (const charge of stripe.charges.list({ limit: 100 })) {
    if (charge.status === 'succeeded' && charge.metadata.purchase_id?.startsWith('purchase-') && charge.metadata.credit_package_id)
      charges.push(charge);
  }
  const purchases = (await db.collection('billing-purchases').get()).docs.map(doc => doc.data());
  for (const purchase of purchases) {
    if (purchase.paidAt)
      purchase.checkoutGross = await checkoutTotal(db, purchase);
  }
  const identities = [];
  for (const id of new Set(purchases.map(purchase => purchase.apiKeyUuid))) {
    const ref = db.collection('api-key-credit').doc(id);
    identities.push(await db.runTransaction(async tx => {
      const balance = await tx.get(ref);
      const lots = await tx.get(ref.collection('lots'));
      const events = await tx.get(ref.collection('ledger'));
      return {
        id,
        aggregateBalance: balance.data()?.credit ?? 0,
        lots: lots.docs.map(doc => doc.data()),
        ledgerEvents: events.docs.map(doc => doc.data()),
      };
    }, { readOnly: true }));
  }
  return [charges, purchases, identities];
}

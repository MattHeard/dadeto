import { createAuditHandler } from './reconciliation.js';
import { createPurchaseControl } from '../../core/cloud/billing/purchase-control.js';
import { bindBillingRead } from '../billing/read-funding.js';
import { withBillingCors } from './http-cors.js';
import Stripe from 'stripe';
import { verifyBillingIdToken } from './firebase-auth.js';
import { Firestore } from '../get-api-key-credit-v2/get-api-key-credit-v2-gcf.js';
import { createBillingRuntime } from './runtime-adapter.js';
import { createBillingRefundRequestHandler } from '../../core/cloud/billing/refund-request-core.js';
import { createBillingTransactionRunner } from './transaction-effect-adapter.js';
import { createPublicBillingOffersHandler } from '../../core/cloud/billing/public-offers-core.js';
import { sendPublicBillingOffersResponse } from './effect-adapters.js';
import { createBillingHttpHandler } from './http-handler.js';
import { createStripeRefundAdapter } from './refund-stripe-adapter.js';
import { sha256Utf8 } from './refund-identity-adapter.js';
const db = new Firestore({ databaseId: process.env.DATABASE_ID });
const billingEnabled = process.env.BILLING_ENABLED === 'true';
const billing = createBillingRuntime(db, {
  billingEnabled,
  runBillingTransaction: createBillingTransactionRunner(db),
});
const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const stripe = stripeSecretKey ? new Stripe(stripeSecretKey) : null;
const handleOffers = createPublicBillingOffersHandler({
  listActivePackages: async () => {
    const snapshot = await db.collection('billing-packages').where('active', '==', true).get();
    return snapshot.docs.map(doc => ({ packageId: doc.id, ...doc.data() }));
  },
  getCurrentPricingSnapshot: billing.getCurrentPricingSnapshot,
  billingEnabled: createPurchaseControl(db, process.env),
});
const handleRefund = createBillingRefundRequestHandler({
  sha256Utf8,
  stripeConfigured: Boolean(stripe),
  verifyIdToken: verifyBillingIdToken,
  getPurchase: billing.getPurchase,
  createRefundIntent: billing.createRefundIntent,
  createStripeRefund: createStripeRefundAdapter(stripe),
  recordRefundSubmission: billing.recordRefundSubmission,
  markRefundIntentAmbiguous: billing.markRefundIntentAmbiguous,
});
const readOffers = bindBillingRead(db, 'view-credit-packages', handleOffers);
const route = (read, refund, methods) =>
  withBillingCors(createBillingHttpHandler(read, sendPublicBillingOffersResponse, refund), methods, process.env);
export const handle = route(readOffers, handleRefund, ['GET', 'POST']);
export const offers = route(readOffers, null, ['GET']);
export const refunds = route(null, handleRefund, ['POST']);
export const audit = createAuditHandler(db, stripe);

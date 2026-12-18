import { checkoutOrigin } from './checkout-origin.js';
import { provisionCheckoutAccount } from './checkout-account.js';
import { randomUUID } from 'node:crypto';
import { createBetaPurchaseWriter } from '../../core/cloud/billing/beta-purchase-budget.js';
import { createPurchaseControl } from '../../core/cloud/billing/purchase-control.js';
import { withBillingCors } from '../billing/http-cors.js';
import Stripe from 'stripe';
import { verifyBillingIdToken } from '../billing/firebase-auth.js';
import { Firestore } from '../get-api-key-credit-v2/get-api-key-credit-v2-gcf.js';
import { createDb } from '../../core/cloud/get-api-key-credit-v2/create-db.js';
import { createBillingRuntime } from '../billing/runtime-adapter.js';
import { createBillingTransactionRunner } from '../billing/transaction-effect-adapter.js';
import { createCheckoutSessionDependencies } from '../../core/cloud/create-checkout-session/runtime-core.js';
import { createCheckoutSessionExpressHandle } from '../../core/cloud/create-checkout-session/create-checkout-session-core.js';
import { createEffectHttpBoundary, createEffectInvocationBoundary } from '../allow-effects.js';
import { createCheckoutResponseAdapter, createCustomerMappingWriter } from './effect-adapters.js';
import { warnIfStripeUnavailable } from './startup-effect-adapters.js';
import { createCheckoutStripeAdapters } from './stripe-effects.js';
const db = createDb(Firestore, process.env);
const billing = createBillingRuntime(db, {
  billingEnabled: process.env.BILLING_ENABLED === 'true',
  runBillingTransaction: createBillingTransactionRunner(db),
});
const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const stripe = stripeSecretKey ? new Stripe(stripeSecretKey) : null;
void createEffectInvocationBoundary(permission =>
  warnIfStripeUnavailable(permission, Boolean(stripe), console.warn)
)();
const dependencies = createCheckoutSessionDependencies({
  db,
  billing: { ...billing, createPurchase: createBetaPurchaseWriter(db, process.env.DENDRITE_ENVIRONMENT === 'prod') },
  verifyIdToken: verifyBillingIdToken,
  ...createCheckoutStripeAdapters(stripe),
  saveCustomerMappings: createCustomerMappingWriter(db),
  publicBillingOrigin: process.env.PUBLIC_BILLING_ORIGIN,
  stripeConfigured: Boolean(stripe),
  billingEnabled: createPurchaseControl(db, process.env),
});
const checkout = createEffectHttpBoundary((allowEffects, request, response) => {
  const checkoutHandle = createCheckoutSessionExpressHandle({
    ...dependencies,
    publicBillingOrigin: checkoutOrigin(process.env.DENDRITE_ENVIRONMENT,
      request.headers?.origin, dependencies.publicBillingOrigin),
    resolveApiKeyUuidForUid: uid =>
      provisionCheckoutAccount(allowEffects, db, uid, randomUUID),
  });
  return checkoutHandle(allowEffects, request, createCheckoutResponseAdapter(response));
});
export const handle = withBillingCors(checkout, ['POST'], process.env);

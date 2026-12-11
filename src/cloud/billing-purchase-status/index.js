import { bindBillingRead } from '../billing/read-funding.js';
import { withBillingCors } from '../billing/http-cors.js';
import { createFetchCredit } from '../../core/cloud/get-api-key-credit-v2/get-api-key-credit-v2-core.js';
import { verifyBillingIdToken } from '../billing/firebase-auth.js';
import { Firestore } from '../get-api-key-credit-v2/get-api-key-credit-v2-gcf.js';
import { createBillingRuntime } from '../billing/runtime-adapter.js';
import { createPurchaseStatusHandler } from '../../core/cloud/billing/purchase-status-core.js';
import { sendPurchaseStatusResponse } from './effect-adapters.js';
import { createPurchaseStatusHttpHandler } from './http-handler.js';
import { createBillingTransactionRunner } from '../billing/transaction-effect-adapter.js';

const db = new Firestore({ databaseId: process.env.DATABASE_ID });
const billing = createBillingRuntime(db, {
  runBillingTransaction: createBillingTransactionRunner(db),
});
const handleStatus = createPurchaseStatusHandler({
  verifyIdToken: verifyBillingIdToken,
  getPurchaseByCheckoutSession: billing.getPurchaseByCheckoutSession,
  getBalance: createFetchCredit(db),
});

const handler = createPurchaseStatusHttpHandler(
  bindBillingRead(db, 'check-credit-purchase', handleStatus),
  sendPurchaseStatusResponse
);
export const handle = withBillingCors(handler, ['GET'], process.env);

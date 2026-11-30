import { getApiKeyCreditSnapshot } from '../../core/cloud/get-api-key-credit-v2/get-api-key-credit-snapshot.js';
import { verifyBillingIdToken } from './firebase-auth.js';
import { Firestore } from '../get-api-key-credit-v2/get-api-key-credit-v2-gcf.js';
import { createBillingRuntime } from './runtime-adapter.js';
import { createPurchaseStatusHandler } from '../../core/cloud/billing/purchase-status-core.js';
import { createBillingTransactionRunner } from './transaction-effect-adapter.js';

const db = new Firestore({ databaseId: process.env.DATABASE_ID });
const billing = createBillingRuntime(db, {
  runBillingTransaction: createBillingTransactionRunner(db),
});
const handleStatus = createPurchaseStatusHandler({
  verifyIdToken: verifyBillingIdToken,
  getPurchaseByCheckoutSession: billing.getPurchaseByCheckoutSession,
  getBalance: async uuid => (await getApiKeyCreditSnapshot(db, uuid)).data()?.credit ?? 0,
});

export async function handle(req, res) {
  if (req.method !== 'GET') return res.status(405).send('Method not allowed');
  const response = await handleStatus({ sessionId: req.query?.session_id, authorization: req.get?.('authorization') ?? req.headers?.authorization });
  return res.status(response.status).json(response.body);
}

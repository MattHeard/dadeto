import { createHash, randomUUID } from 'node:crypto';
import { createFundedAuthorUuidHandler } from '../../core/cloud/get-author-uuid-v2/funded-author-uuid.js';
import { readDailySnapshot } from '../submit-new-page/daily-funding-price.js';
import { readMarketingAccount } from '../submit-new-page/marketing-account.js';
import { createBillingRuntime } from '../billing/runtime-adapter.js';
import { createBillingTransactionRunner } from '../billing/transaction-effect-adapter.js';

/**
 * Compose the optional billing capability for the author UUID function.
 * @param {object} db Firestore database.
 * @param {Record<string, string|undefined>} environment Runtime environment.
 * @param {(allowEffects: import('../../../types/allow-effects').AllowEffects, uid: string) => Promise<string|null>} resolveBillingIdentity Billing identity reader.
 * @returns {import('../../core/cloud/get-author-uuid-v2/get-author-uuid-v2-core.js').AuthorBillingConfiguration} Billing capability.
 */
export function createGetAuthorUuidV2BillingRuntime(
  db,
  environment,
  resolveBillingIdentity
) {
  if (environment.DENDRITE_USAGE_CHARGING_ENABLED === 'true') {
    return {
      fundedHandler: createFundedAuthorUuidHandler(db, {
        readSnapshot: day => readDailySnapshot(environment, day),
        readAccount: uid => readMarketingAccount(db, uid, environment.STRIPE_MARKETING_READ_KEY),
        attemptId: (uid, key) => createHash('sha256').update(JSON.stringify(['access-author-profile', uid, key])).digest('hex'),
        randomUUID,
      }),
    };
  }
  const enabled = environment.BILLING_ENABLED === 'true';
  return {
    enabled,
    service: createBillingRuntime(db, {
      billingEnabled: enabled,
      runBillingTransaction: createBillingTransactionRunner(db),
    }),
    resolveBillingIdentity,
  };
}

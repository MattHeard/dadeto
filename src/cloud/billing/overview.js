import { dailyPools } from '../../core/cloud/billing/funded-usage-ledger.js';
import { minimumChargeCredits } from '../../core/cloud/billing/dendrite-charge-policy.js';
import { quoteDendriteUsage } from '../../core/cloud/billing/marketing-quote-core.js';
import { createFetchCredit } from '../../core/cloud/get-api-key-credit-v2/get-api-key-credit-v2-core.js';

// Only return the public quote. Evidence, customer identifiers and secret
// configuration must never cross the offers boundary.
function prices(snapshot, day) {
  if (!Array.isArray(snapshot?.entries)) return [];
  return snapshot.entries.map(({ operationId }) => {
    const decision = quoteDendriteUsage(snapshot, day, operationId);
    const credits =
      decision?.mode === 'free' ? 0 : (decision?.quote.priceCredits ?? null);
    return { operationId, credits };
  });
}

async function balance(db, uid) {
  if (!uid) return null;
  const owner = await db.collection('api-key-ownership').doc(uid).get();
  const uuid = owner.data()?.apiKeyUuid;
  if (!uuid) return null;
  const value = await createFetchCredit(db)(uuid);
  return Number.isSafeInteger(value) ? value : null;
}

async function remaining(db, day) {
  const pools =
    (await db.collection('marketing-fund-days').doc(day).get()).data() ??
    dailyPools;
  const { anonymous, registered, paymentMethod } = pools;
  return { anonymous, registered, paymentMethod };
}

/**
 * Read the balance after reservation, scoped exclusively by the verified UID.
 * @param {any} db Named billing database.
 * @param {string} uid Verified Firebase UID or empty for public requests.
 * @param {boolean} enabled Whether usage is enforced.
 * @param {(day:string)=>Promise<any>} readSnapshot Dated registry reader.
 */
export async function readOverview(db, uid, enabled, readSnapshot) {
  const day = new Date().toISOString().slice(0, 10);
  const [credit, snapshot, pools] = await Promise.all([
    balance(db, uid),
    readSnapshot(day).catch(() => null),
    enabled ? remaining(db, day) : null,
  ]);
  return {
    credit,
    enabled,
    day,
    minimumChargeCredits,
    pools,
    prices: prices(snapshot, day),
  };
}

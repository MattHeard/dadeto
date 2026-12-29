import { balance, remaining } from './overview-balances.js';
import { minimumChargeCredits } from '../../logic/core/cloud/billing/dendrite-charge-policy.js';
import { quoteDendriteUsage } from '../../core/cloud/billing/marketing-quote-core.js';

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

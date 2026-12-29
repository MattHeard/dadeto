import { dailyPools } from '../../core/cloud/billing/funded-usage-ledger.js';
import { createFetchCredit } from '../get-api-key-credit-v2/credit-reader.js';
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
export { balance, remaining };

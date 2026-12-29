import { cloudHandlers } from '../../src/local/gcp-simulator/cloud-handlers.js';
import { createFakeFirestore } from '../../src/core/local/gcp-simulator/fake-firestore.js';

test('reads simulated balances from the local credit collection', async () => {
  const db = createFakeFirestore();
  const read = cloudHandlers.createFetchCredit(db);
  await expect(read('key')).resolves.toBe(0);
  await db.doc('api-key-credit/key').set({ credit: 19 });
  await expect(read('key')).resolves.toBe(19);
});

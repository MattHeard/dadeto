/**
 * @param {Record<string, string|undefined>} environment Pricing source configuration.
 * @param {string} day UTC valuation date.
 * @returns {Promise<any>} Daily published snapshot.
 */
export async function readDailySnapshot(environment, day) {
  const bucketName = environment.DENDRITE_MARKETING_SHADOW_BUCKET;
  if (!bucketName) throw new Error('Dendrite pricing bucket is unavailable');
  const { getStorage } = await import('firebase-admin/storage');
  const prefix = environment.DENDRITE_MARKETING_PRICE_PREFIX ?? 'prices/';
  const file = getStorage().bucket(bucketName).file(`${prefix}${day}.json`);
  const [bytes] = await file.download();
  return JSON.parse(bytes.toString('utf8'));
}

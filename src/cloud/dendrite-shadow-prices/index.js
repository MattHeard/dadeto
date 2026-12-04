import { Storage } from '@google-cloud/storage';
import { nextValuationDate, publishDendritePrices } from './publish.js';

export async function handle(request, response) {
  if (request.method !== 'POST') {
    response.set('Allow', 'POST').sendStatus(405);
    return;
  }

  const scheduledAt = request.get('x-cloudscheduler-scheduletime');
  if (!scheduledAt) {
    response.sendStatus(400);
    return;
  }

  try {
    const valuationDate = nextValuationDate(scheduledAt);
    const bucket = new Storage().bucket(
      process.env.DENDRITE_PRICE_HISTORY_BUCKET
    );
    await publishDendritePrices(bucket, valuationDate);
    console.info('Dendrite shadow prices published', { valuationDate });
    response.status(204).end();
  } catch (error) {
    console.error('Dendrite shadow price publication failed', {
      code: error.code,
      name: error.name,
    });
    response.sendStatus(500);
  }
}

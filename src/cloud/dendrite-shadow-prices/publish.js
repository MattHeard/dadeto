import { reconcileDendriteUsage } from '../../../scripts/dendrite-price-reconciliation.js';
import { serializeDendritePriceSnapshot } from '../../../scripts/dendrite-price-snapshot.js';

export function nextValuationDate(scheduleTime) {
  const instant = Date.parse(scheduleTime);
  if (!Number.isFinite(instant)) {
    throw new TypeError(
      'Expected the original Cloud Scheduler invocation time'
    );
  }
  return new Date(instant + 86_400_000).toISOString().slice(0, 10);
}

export async function publishDendritePrices(bucket, valuationDate) {
  const [input] = await bucket.file(`inputs/${valuationDate}.json`).download();
  const data = JSON.parse(input.toString('utf8'));
  const { reconciliation, estimates } = data;
  if (
    data.valuationDate !== valuationDate ||
    !reconciliation ||
    !Array.isArray(estimates) ||
    !estimates.every(
      ({ paths, observed }) =>
        paths === undefined &&
        observed?.basis === 'reconciled-billing' &&
        observed.observationDate === reconciliation.observationDate &&
        observed.billingEvidence === reconciliation.billingEvidence
    )
  ) {
    throw new TypeError('Expected dated reconciled billing evidence');
  }

  reconcileDendriteUsage({
    ...reconciliation,
    intents: estimates.map(({ intentId, observed }) => ({
      intentId,
      successfulIntents: observed.successfulIntents,
      usage: observed.usage,
    })),
  });

  const snapshot = serializeDendritePriceSnapshot(input);
  const target = bucket.file(`prices/${valuationDate}.json`);
  try {
    await target.save(snapshot, {
      contentType: 'application/json',
      resumable: false,
      preconditionOpts: { ifGenerationMatch: 0 },
    });
  } catch (error) {
    if (error.code !== 412) throw error;
    const [existing] = await target.download();
    if (existing.toString('utf8') !== snapshot) throw error;
  }
}

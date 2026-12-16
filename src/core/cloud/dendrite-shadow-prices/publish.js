import { quoteDendriteUsage } from '../billing/marketing-quote-core.js';

const createOptions = {
  contentType: 'application/json',
  resumable: false,
  preconditionOpts: { ifGenerationMatch: 0 },
};

import { reconcileDendriteUsage } from './dendrite-price-reconciliation.js';

/**
 * Find the next UTC day from the original invocation timestamp.
 * @param {string} scheduleTime Original schedule time.
 * @returns {string} UTC valuation date.
 */
export function nextValuationDate(scheduleTime) {
  const instant = Date.parse(scheduleTime);
  if (!Number.isFinite(instant)) {
    throw new TypeError(
      'Expected the original Cloud Scheduler invocation time'
    );
  }
  const nextDay = new Date(instant + 86_400_000);
  return nextDay.toISOString().split('T', 1)[0];
}

/**
 * Read an explicit allocation or derive one from captured CDN evidence.
 * @param {any} bucket Cloud Storage bucket interface.
 * @param {string} valuationDate UTC valuation date.
 * @param {{prepare: (bytes: Buffer) => Buffer, capture?: () => Promise<Buffer>}} [evidenceSource] Aggregate evidence adapter.
 * @returns {Promise<Buffer>} Serialized pricing input.
 */
async function downloadPriceInput(bucket, valuationDate, evidenceSource) {
  try {
    const [input] = await bucket
      .file(`inputs/${valuationDate}.json`)
      .download();
    return input;
  } catch (error) {
    if (error.code !== 404 || !evidenceSource) throw error;
    const file = bucket.file(`evidence/${valuationDate}.json`);
    try {
      const [evidence] = await file.download();
      return evidenceSource.prepare(evidence);
    } catch (missing) {
      if (missing.code !== 404 || !evidenceSource.capture) throw missing;
      const evidence = await evidenceSource.capture();
      const input = evidenceSource.prepare(evidence);
      try {
        await file.save(evidence, createOptions);
        return input;
      } catch (conflict) {
        if (conflict.code !== 412) throw conflict;
        const [existing] = await file.download();
        return evidenceSource.prepare(existing);
      }
    }
  }
}

/**
 * Write a reconciled price snapshot with a create-only precondition.
 * @param {any} bucket Cloud Storage bucket interface.
 * @param {string} valuationDate UTC valuation date.
 * @param {(bytes: Uint8Array) => string} serializeSnapshot Snapshot serializer.
 * @param {{prepare: (bytes: Buffer) => Buffer, capture?: () => Promise<Buffer>}} [evidenceSource] Aggregate evidence adapter.
 * @returns {Promise<void>} Publication result.
 */
export async function publishDendritePrices(
  bucket,
  valuationDate,
  serializeSnapshot,
  evidenceSource
) {
  const input = await downloadPriceInput(bucket, valuationDate, evidenceSource);
  const data = JSON.parse(input.toString('utf8'));
  /** @type {{reconciliation: any, estimates: {intentId: string, paths?: unknown, observed: any}[]}} */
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

  if (estimates.length || reconciliation.status !== 'cdn-unreconciled') {
    reconcileDendriteUsage({
      ...reconciliation,
      intents: estimates.map(({ intentId, observed }) => ({
        intentId,
        successfulIntents: observed.successfulIntents,
        attemptedIntents: observed.attemptedIntents,
        costCoverage: observed.costCoverage,
        usage: observed.usage,
      })),
    });
  }
  const snapshot = serializeSnapshot(input);
  const target = bucket.file(`prices/${valuationDate}.json`);
  try {
    await target.save(snapshot, createOptions);
  } catch (error) {
    if (error.code !== 412) throw error;
    const [existing] = await target.download();
    if (existing.toString('utf8') !== snapshot) throw error;
  }
}

/**
 * Verify every handler with the production quote reader before storage.
 * @param {string} contents Serialized snapshot.
 * @param {string} day Expected UTC date.
 * @param {string[]} handlers Catalog handler IDs.
 * @returns {number} Count of verified handlers.
 */
export function verifyHandlerQuotes(contents, day, handlers) {
  const snapshot = JSON.parse(contents);
  if (!handlers.length) throw new Error('Empty handler catalog');
  for (const id of handlers) {
    const decision = quoteDendriteUsage(snapshot, day, id);
    if (!decision) throw new Error('Unavailable daily handler quote');
  }
  return handlers.length;
}

/**
 * Bind the scheduled publisher to its HTTP and Storage adapters.
 * @param {{getBucket: () => any, prepareSnapshot: (bytes: Uint8Array, day: string) => {contents:string, verifiedHandlers:number}, getEvidenceSource?: (scheduledAt: string, valuationDate: string) => {captureActivity: (bucket:any)=>Promise<void>, prepare: (bytes: Buffer) => Buffer, capture: () => Promise<Buffer>}, logger: {info: (...args: any[]) => void, error: (...args: any[]) => void}}} effects Runtime dependencies.
 * @returns {(request: any, response: any) => Promise<void>} Scheduled HTTP handler.
 */
export function createPublisherHandle({
  getBucket,
  prepareSnapshot,
  getEvidenceSource,
  logger,
}) {
  return async function handle(request, response) {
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
      const bucket = getBucket();
      let contents = '';
      let verifiedHandlers = 0;
      const source = getEvidenceSource?.(scheduledAt, valuationDate);
      await publishDendritePrices(
        bucket,
        valuationDate,
        bytes => {
          const prepared = prepareSnapshot(bytes, valuationDate);
          contents = prepared.contents;
          verifiedHandlers = prepared.verifiedHandlers;
          return contents;
        },
        source
      );
      const [stored] = await bucket
        .file(`prices/${valuationDate}.json`)
        .download();
      if (stored.toString('utf8') !== contents)
        throw new Error('Daily quote readback failed');
      logger.info('Dendrite shadow prices published', {
        valuationDate,
        verifiedHandlers,
      });
      await source
        ?.captureActivity(bucket)
        .catch(() => logger.error('Activity capture failed'));
      response.status(204).end();
    } catch (error) {
      logger.error('Dendrite shadow price publication failed', {
        code: error.code,
        name: error.name,
      });
      response.sendStatus(500);
    }
  };
}

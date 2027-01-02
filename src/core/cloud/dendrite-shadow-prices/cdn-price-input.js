import { reconcileDendriteUsage } from './dendrite-price-reconciliation.js';

/** @typedef {{service_id: string, sku_id: string, sku_description: string, usage_date: string, pricing_unit: string, quantity: string, cost_usd_before_credits: string}} BillingRow */
/** @typedef {{schemaVersion: number, observationDate: string, intents: Record<string, Record<string, number>>, [key: string]: unknown}} ReaderSummary */
/** @typedef {{billing: BillingRow[], reader: ReaderSummary, observationDate: string, valuationDate: string, sourceCommit: string, cutoff: string}} Evidence */

/**
 * Build a dated pricing input from an immutable aggregate CDN evidence bundle.
 * @param {Uint8Array} bytes Original evidence bytes.
 * @param {string} digest SHA-256 of the original evidence bytes.
 * @returns {Buffer} Serialized reconciled price input.
 */
export function buildCdnPriceInput(bytes, digest) {
  /** @type {Evidence} */
  const {
    billing,
    reader,
    observationDate,
    valuationDate,
    sourceCommit,
    cutoff,
  } = JSON.parse(new TextDecoder().decode(bytes));
  if (
    reader.schemaVersion !== 2 ||
    reader.observationDate !== observationDate
  ) {
    throw new TypeError(
      'Expected same-day reader observations with origin fill'
    );
  }

  const scale = 10n ** 38n;
  /**
   * @param {string} value Billing decimal.
   * @returns {bigint} Fixed-point billing decimal.
   */
  function decimal(value) {
    if (typeof value !== 'string' || !/^\d+(?:\.\d{1,38})?$/.test(value)) {
      throw new TypeError('Expected a nonnegative billing decimal');
    }
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole + fraction.padEnd(38, '0'));
  }

  /** @type {{meter: string, serviceId: string, sku: (row: BillingRow) => boolean, unit: string, fields: string[]}[]} */
  const meters = [
    {
      meter: 'cloud_cdn.cache_lookup',
      serviceId: 'E505-1604-58F8',
      sku: row => row.sku_id === '4762-E550-B5D2',
      unit: 'count',
      fields: ['cacheLookups'],
    },
    {
      meter: 'cloud_cdn.cache_transfer_byte',
      serviceId: 'E505-1604-58F8',
      sku: row =>
        /^Networking Cloud CDN Traffic Cache Data Transfer to /.test(
          row.sku_description
        ),
      unit: 'gibibyte',
      fields: ['servedCacheBytes', 'backendResponseBytesWithCacheFill'],
    },
    {
      meter: 'cloud_cdn.cache_fill_byte',
      serviceId: '95FF-2EF5-5EA1',
      sku: row => /^Cloud CDN (?:.* )?Cache Fill/.test(row.sku_description),
      unit: 'gibibyte',
      fields: ['cacheFillBytes'],
    },
  ];

  /**
   * @param {unknown[]} counts Reader counters.
   * @returns {number} Total count.
   */
  function sumCounts(counts) {
    if (
      !counts.every(
        count =>
          typeof count === 'number' && Number.isSafeInteger(count) && count >= 0
      )
    ) {
      throw new TypeError('Expected nonnegative reader counts');
    }
    return counts.map(Number).reduce((total, count) => total + count, 0);
  }

  const intents = Object.entries(reader.intents).flatMap(
    ([intentId, counts]) => {
      const successfulIntents = sumCounts([
        counts.responses2xx,
        counts.responses304,
      ]);
      return successfulIntents === 0
        ? []
        : [
            {
              intentId,
              successfulIntents,
              attemptedIntents: counts.requests,
              usage: meters.map(({ meter, fields }) => ({
                meter,
                quantity: sumCounts(fields.map(field => counts[field])),
              })),
            },
          ];
    }
  );

  /** @type {Record<string, {unitCostUsd: string, basis: string, skuIds: string[], observedQuantity: number}>} */
  const rates = {};
  /** @type {{meter: string, quantity: number}[]} */
  const unallocatedUsage = [];
  const billedUsage = [];
  for (const [index, specification] of meters.entries()) {
    const { meter, serviceId, sku, unit, fields } = specification;
    const rows = billing.filter(
      row => row.service_id === serviceId && sku(row)
    );
    if (
      rows.some(
        row => row.usage_date !== observationDate || row.pricing_unit !== unit
      )
    ) {
      throw new TypeError(`Unexpected billing day or unit for ${meter}`);
    }
    const billed = rows.reduce(
      (total, row) => total + decimal(row.quantity),
      0n
    );
    const measured = billed * (unit === 'count' ? 1n : 2n ** 30n);
    const quantity = Number((measured + scale / 2n) / scale);
    const observed = sumCounts([
      ...Object.values(reader.intents).flatMap(counts =>
        fields.map(field => counts[field])
      ),
      ...fields.map(
        field =>
          reader[`unclassified${field[0].toUpperCase()}${field.slice(1)}`]
      ),
    ]);
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      observed > quantity
    ) {
      throw new RangeError(`Incomplete or overallocated billing for ${meter}`);
    }

    const cost = rows.reduce(
      (total, row) => total + decimal(row.cost_usd_before_credits),
      0n
    );
    const rate = (cost * 10n ** 18n + measured / 2n) / measured;
    const digits = rate.toString().padStart(19, '0');
    rates[meter] = {
      unitCostUsd: `${digits.slice(0, -18)}.${digits.slice(-18)}`,
      basis: 'blended-billing-export-before-credits',
      skuIds: [...new Set(rows.map(row => row.sku_id))].sort(),
      observedQuantity: observed,
    };
    const allocated = intents.reduce(
      (total, intent) => total + intent.usage[index].quantity,
      0
    );
    unallocatedUsage.push({ meter, quantity: quantity - allocated });
    billedUsage.push({ meter, quantity });
  }

  if (!intents.length) throw new RangeError('No successful CDN reader intents');
  const input = reconcileDendriteUsage({
    billingEvidence: `cdn:${observationDate}:${cutoff}:sha256:${digest}`,
    observationDate,
    valuationDate,
    sourceCommit,
    rates,
    billedUsage,
    unallocatedUsage,
    intents,
  });
  const serialized = JSON.stringify(input, null, 2);
  return Buffer.from(`${serialized}\n`);
}

/**
 * Isolate aggregate allocation failures from independent handler models.
 * @param {Uint8Array} bytes Original CDN evidence.
 * @param {string} digest SHA-256 of evidence.
 * @returns {Buffer} Pricing input without any measured rows on mismatch.
 */
export function prepareDailyInput(bytes, digest) {
  try {
    return buildCdnPriceInput(bytes, digest);
  } catch (error) {
    if (
      !(error instanceof RangeError) ||
      (error.message !== 'No successful CDN reader intents' &&
        !error.message.startsWith('Incomplete or overallocated billing for '))
    )
      throw error;
    const { valuationDate, sourceCommit, observationDate } = JSON.parse(
      new TextDecoder().decode(bytes)
    );
    return Buffer.from(
      JSON.stringify({
        valuationDate,
        sourceCommit,
        estimates: [],
        reconciliation: {
          status: 'cdn-unreconciled',
          observationDate,
          evidenceSha256: digest,
        },
      })
    );
  }
}

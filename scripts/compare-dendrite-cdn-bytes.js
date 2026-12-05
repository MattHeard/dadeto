import { readFileSync } from 'node:fs';

const [billingPath, readerPath, mappingPath] = process.argv.slice(2);
const billing = JSON.parse(readFileSync(billingPath, 'utf8'));
const reader = JSON.parse(readFileSync(readerPath, 'utf8'));
const mappings = JSON.parse(readFileSync(mappingPath, 'utf8'));

const scale = 10n ** 38n;
const gibibyte = 2n ** 30n;
const usedLocations = new Set();
const usedSkus = new Set();

function scaledGiB(quantity) {
  if (typeof quantity !== 'string' || !/^\d+(?:\.\d{1,38})?$/.test(quantity)) {
    throw new TypeError(
      'Expected a nonnegative billing quantity in decimal GiB'
    );
  }
  const [whole, fraction = ''] = quantity.split('.');
  return BigInt(whole) * scale + BigInt(fraction.padEnd(38, '0'));
}

function compare({ meter, serviceId, skuId, locations }) {
  if (
    !['transfer', 'fill'].includes(meter) ||
    !Array.isArray(locations) ||
    !locations.length
  ) {
    throw new TypeError(
      'Expected transfer or fill and explicit cache locations'
    );
  }
  const sku = `${serviceId}/${skuId}`;
  if (usedSkus.has(sku)) throw new Error(`Duplicate billing SKU: ${sku}`);
  usedSkus.add(sku);
  const rows = billing.filter(
    row => row.service_id === serviceId && row.sku_id === skuId
  );
  if (
    !rows.length ||
    !rows.every(
      row =>
        row.usage_date === reader.observationDate &&
        row.pricing_unit === 'gibibyte'
    )
  ) {
    throw new TypeError(`Expected same-day GiB billing rows for ${sku}`);
  }
  const billedGiB = rows.reduce(
    (total, row) => total + scaledGiB(row.quantity),
    0n
  );
  const billedBytes = (billedGiB * gibibyte + scale / 2n) / scale;
  const byIntent = new Map();
  for (const location of locations) {
    const key = `${meter}/${location}`;
    if (!/^[A-Z]{3}$/.test(location) || usedLocations.has(key)) {
      throw new Error(`Invalid or overlapping location: ${key}`);
    }
    usedLocations.add(key);
    for (const [intent, usage] of Object.entries(
      reader.cacheLocations[location] ?? {}
    )) {
      const counts =
        meter === 'fill'
          ? [usage.cacheFillBytes]
          : [usage.servedCacheBytes, usage.backendResponseBytesWithCacheFill];
      if (!counts.every(count => Number.isSafeInteger(count) && count >= 0)) {
        throw new TypeError(`Invalid observed bytes for ${location}/${intent}`);
      }
      const bytes = counts.reduce((total, count) => total + BigInt(count), 0n);
      byIntent.set(intent, (byIntent.get(intent) ?? 0n) + bytes);
    }
  }
  const observedBytes = [...byIntent.values()].reduce(
    (total, bytes) => total + bytes,
    0n
  );
  return {
    meter,
    serviceId,
    skuId,
    locations,
    billedBytes: billedBytes.toString(),
    observedBytes: observedBytes.toString(),
    billedMinusObservedBytes: (billedBytes - observedBytes).toString(),
    byIntent: Object.fromEntries(
      [...byIntent].map(([intent, count]) => [intent, count.toString()])
    ),
  };
}

if (
  !Array.isArray(mappings) ||
  mappings.length === 0 ||
  !reader.cacheLocations
) {
  throw new TypeError(
    'Expected regional mappings and a cache location summary'
  );
}
process.stdout.write(
  `${JSON.stringify(
    {
      observationDate: reader.observationDate,
      basis: 'cache-location-proxy',
      comparisons: mappings.map(compare),
    },
    null,
    2
  )}\n`
);

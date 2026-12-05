import { readFileSync } from 'node:fs';

const [billingPath, readerPath] = process.argv.slice(2);
const billing = JSON.parse(readFileSync(billingPath, 'utf8'));
const reader = JSON.parse(readFileSync(readerPath, 'utf8'));

const lookupRows = billing.filter(
  row => row.service_id === 'E505-1604-58F8' && row.sku_id === '4762-E550-B5D2'
);
if (
  lookupRows.length === 0 ||
  !lookupRows.every(
    row =>
      row.usage_date === reader.observationDate &&
      row.pricing_unit === 'count' &&
      /^\d+$/.test(row.quantity)
  )
) {
  throw new TypeError(
    'Expected CDN lookup billing rows for the reader observation day'
  );
}

const byIntent = Object.fromEntries(
  Object.entries(reader.intents).map(([intent, usage]) => [
    intent,
    usage.cacheLookups,
  ])
);
const counts = [...Object.values(byIntent), reader.unclassifiedCacheLookups];
if (!counts.every(count => Number.isSafeInteger(count) && count >= 0)) {
  throw new TypeError('Expected nonnegative integer lookup counts');
}

const billed = lookupRows.reduce(
  (total, row) => total + BigInt(row.quantity),
  0n
);
const observed = counts.reduce((total, count) => total + BigInt(count), 0n);
if (observed > billed) {
  throw new RangeError(
    `Observed CDN lookups exceed billed quantity by ${observed - billed}`
  );
}
process.stdout.write(
  `${JSON.stringify(
    {
      observationDate: reader.observationDate,
      billedLookups: billed.toString(),
      observedLookups: observed.toString(),
      byIntent,
      observedUnclassifiedLookups: reader.unclassifiedCacheLookups,
      unexplainedBilledLookups: (billed - observed).toString(),
    },
    null,
    2
  )}\n`
);

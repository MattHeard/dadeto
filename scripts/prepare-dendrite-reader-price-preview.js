import { readFileSync } from 'node:fs';

const { summary, rates, valuationDate, sourceCommit } = JSON.parse(
  readFileSync(0, 'utf8')
);
if (summary.schemaVersion !== 1)
  throw new TypeError('Expected reader observation summary version 1');

const estimates = ['browse-story-index', 'read-story-contribution'].flatMap(
  intentId => {
    const {
      responses2xx,
      responses304,
      cacheLookups,
      servedCacheBytes,
      cacheFillBytes,
    } = summary.intents[intentId];
    const quantities = [
      responses2xx,
      responses304,
      cacheLookups,
      servedCacheBytes,
      cacheFillBytes,
    ];
    if (
      !quantities.every(
        quantity => Number.isSafeInteger(quantity) && quantity >= 0
      )
    ) {
      throw new TypeError(`Missing or invalid reader counts for ${intentId}`);
    }
    const successfulIntents = responses2xx + responses304;
    if (!successfulIntents) return [];
    return [
      {
        intentId,
        observed: {
          basis: 'partial-cdn-observation',
          observationDate: summary.observationDate,
          successfulIntents,
          usage: [
            { meter: 'cloud_cdn.cache_lookup', quantity: cacheLookups },
            {
              meter: 'cloud_cdn.served_cache_byte',
              quantity: servedCacheBytes,
            },
            { meter: 'cloud_cdn.cache_fill_byte', quantity: cacheFillBytes },
          ],
        },
      },
    ];
  }
);
process.stdout.write(
  JSON.stringify({ valuationDate, sourceCommit, rates, estimates }, null, 2) +
    '\n'
);

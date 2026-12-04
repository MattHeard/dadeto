import { readFileSync } from 'node:fs';
import { reconcileDendriteUsage } from '../src/core/cloud/dendrite-shadow-prices/dendrite-price-reconciliation.js';

const input = JSON.parse(readFileSync(0, 'utf8'));
process.stdout.write(
  JSON.stringify(reconcileDendriteUsage(input), null, 2) + '\n'
);

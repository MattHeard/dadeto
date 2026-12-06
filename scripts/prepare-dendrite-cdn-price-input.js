import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildCdnPriceInput } from '../src/core/cloud/dendrite-shadow-prices/cdn-price-input.js';

const bytes = readFileSync(0);
process.stdout.write(
  buildCdnPriceInput(bytes, createHash('sha256').update(bytes).digest('hex'))
);

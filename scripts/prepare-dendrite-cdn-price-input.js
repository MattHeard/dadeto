import { readFileSync } from 'node:fs';
import { buildCdnPriceInput } from '../src/core/cloud/dendrite-shadow-prices/cdn-price-input.js';

process.stdout.write(buildCdnPriceInput(readFileSync(0)));

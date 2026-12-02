import { readFileSync } from 'node:fs';
import { calculateCostRegistryEntry } from '../src/core/cloud/billing/cost-registry-core.js';

const input = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(calculateCostRegistryEntry(input), null, 2));

import { readFileSync } from 'node:fs';
import { summarizeReaderObservations } from '../src/core/cloud/dendrite-shadow-prices/reader-observations.js';

const entries = JSON.parse(readFileSync(0, 'utf8'));
const summary = summarizeReaderObservations(entries, process.argv[2]);
process.stdout.write(JSON.stringify(summary, null, 2) + '\n');

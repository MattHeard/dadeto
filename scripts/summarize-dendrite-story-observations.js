import { readFileSync } from 'node:fs';
import { summarizeWritingObservations } from '../src/core/cloud/dendrite-shadow-prices/writing-observations.js';

const [observationDate, cutoff, intent = 'start-story'] = process.argv.slice(2);
const entries = JSON.parse(readFileSync(0, 'utf8'));
const summary = summarizeWritingObservations(
  entries,
  observationDate,
  cutoff,
  intent
);
process.stdout.write(JSON.stringify(summary, null, 2) + '\n');

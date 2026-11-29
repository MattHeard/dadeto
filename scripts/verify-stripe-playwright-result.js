import { readFileSync } from 'node:fs';

const report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const pending = [...report.suites];
const results = [];

while (pending.length > 0) {
  const suite = pending.pop();
  pending.push(...(suite.suites ?? []));
  for (const spec of suite.specs ?? []) {
    if (
      spec.file.endsWith('stripe-real-payment.spec.ts') &&
      spec.title ===
        'Stripe Checkout credits the Dadeto purchase and a refund reverses it'
    ) {
      results.push(...spec.tests);
    }
  }
}

if (
  results.length !== 1 ||
  results[0].expectedStatus !== 'passed' ||
  results[0].status !== 'expected' ||
  results[0].results.at(-1)?.status !== 'passed'
) {
  throw new Error(
    'Hosted Stripe Checkout, webhook credit and refund did not pass.'
  );
}
console.log('Verified hosted Stripe Checkout, webhook credit and refund.');

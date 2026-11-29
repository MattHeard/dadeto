import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const revision = process.argv[2] ?? 'HEAD';
const commit = execFileSync(
  'git',
  ['rev-parse', '--verify', '--end-of-options', `${revision}^{commit}`],
  { encoding: 'utf8' }
).trim();

// Hash tracked Git objects so the result is independent of the checkout,
// timestamps, and generated files. Shared code is included conservatively.
const inputs = execFileSync(
  'git',
  [
    'ls-tree',
    '-r',
    '-z',
    commit,
    '--',
    'infra',
    'src/cloud',
    'src/core',
    'src/logic',
    'src/adapters',
    'src/build',
    'types',
    'vendor',
    'package.json',
    'package-lock.json',
    '.github/workflows/gcp-test.yml',
    '.github/workflows/gcp-prod.yml',
    'scripts',
    'test/e2e/payment-webhook.spec.ts',
  ],
  { maxBuffer: 16 * 1024 * 1024 }
);

if (inputs.length === 0)
  throw new Error('No payment integration inputs found.');
const fingerprint = createHash('sha256')
  .update('dadeto-stripe-v1\0')
  .update(inputs)
  .digest('hex');
console.log(fingerprint);

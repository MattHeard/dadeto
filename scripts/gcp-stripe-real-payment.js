import { execFileSync } from 'node:child_process';
import { appendFile, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { provisionStripeAppSandbox } from './provision-stripe-app-sandbox.js';

const { ENVIRONMENT, GOOGLE_PROJECT, REGION, RUNNER_TEMP } = process.env;
if (
  !/^t-[a-f0-9]{8}$/.test(ENVIRONMENT ?? '') ||
  !GOOGLE_PROJECT ||
  !REGION ||
  !RUNNER_TEMP
) {
  throw new Error('A temporary GCP workflow is required.');
}
const sandboxKey = join(RUNNER_TEMP, 'dadeto-real-stripe-key');
const registration = join(RUNNER_TEMP, 'dadeto-real-stripe-registration.json');

function capture(command, args, options = {}) {
  try {
    return execFileSync(command, args, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 60_000,
      ...options,
    }).trim();
  } catch {
    throw new Error(`${command} failed during the Stripe sandbox test.`);
  }
}

function addSecretVersion(name, value) {
  const version = capture(
    'gcloud',
    [
      'secrets',
      'versions',
      'add',
      name,
      '--data-file=-',
      '--project',
      GOOGLE_PROJECT,
      '--format=value(name)',
    ],
    { input: value }
  )
    .split('/')
    .at(-1);
  if (!/^\d+$/.test(version))
    throw new Error('Missing Secret Manager version.');
  return version;
}

async function stripeRequest(key, path, method = 'GET', fields) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}` },
    body: fields && new URLSearchParams(fields),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(
      `Stripe ${method} ${path.split('/')[0]} returned HTTP ${response.status}.`
    );
  }
  return response.json();
}

const phase = process.argv[2];
if (phase === 'provision') {
  const key = await provisionStripeAppSandbox();
  await writeFile(sandboxKey, key, { mode: 0o600, flag: 'wx' });
} else if (phase === 'cleanup') {
  const saved = await readFile(registration, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  try {
    if (saved) {
      const { key, id } = JSON.parse(saved);
      await stripeRequest(key, `webhook_endpoints/${id}`, 'DELETE');
    }
  } finally {
    await rm(registration, { force: true });
    await rm(sandboxKey, { force: true });
  }
} else if (phase === 'prepare') {
  const key = await readFile(sandboxKey, 'utf8');
  if (!key.startsWith('sk_test_')) throw new Error('Expected a sandbox key.');
  const url = capture('gcloud', [
    'run',
    'services',
    'describe',
    `${ENVIRONMENT}-payment-webhook`,
    '--project',
    GOOGLE_PROJECT,
    '--region',
    REGION,
    '--format=value(status.url)',
  ]);
  if (new URL(url).protocol !== 'https:')
    throw new Error('Expected an HTTPS webhook URL.');
  const endpoint = await stripeRequest(key, 'webhook_endpoints', 'POST', [
    ['url', url],
    ...[
      'checkout.session.completed',
      'checkout.session.expired',
      'payment_intent.succeeded',
      'refund.created',
      'refund.updated',
      'charge.refunded',
    ].map(event => ['enabled_events[]', event]),
  ]);
  if (!/^we_[a-zA-Z0-9]+$/.test(endpoint.id ?? ''))
    throw new Error('Missing test webhook ID.');
  await writeFile(registration, JSON.stringify({ key, id: endpoint.id }), {
    mode: 0o600,
    flag: 'wx',
  });
  if (endpoint.livemode !== false || !endpoint.secret?.startsWith('whsec_')) {
    throw new Error('Expected a sandbox webhook signing secret.');
  }
  const apiVersion = addSecretVersion(
    `dadeto-stripe-secret-key-${ENVIRONMENT}`,
    key
  );
  const webhookVersion = addSecretVersion(
    `dadeto-stripe-webhook-secret-${ENVIRONMENT}`,
    endpoint.secret
  );
  const billingOrigin = capture('terraform', [
    'output',
    '-raw',
    'playwright_billing_origin',
  ]);
  if (!/^http:\/\/[0-9.]+$/.test(billingOrigin))
    throw new Error('Expected the ephemeral billing return origin.');
  execFileSync(
    'terraform',
    [
      'apply',
      '-input=false',
      '-auto-approve',
      '-lock-timeout=5m',
      // CLI arguments override prod.auto.tfvars. Never use its environment.
      `-var=environment=${ENVIRONMENT}`,
      `-var=database_id=${ENVIRONMENT}`,
      '-var=create_default_firestore_database=false',
      '-var=billing_enabled=true',
      '-var=stripe_real_e2e=true',
      '-var=dendrite_usage_charging_enabled=true',
      `-var=public_billing_origin=${billingOrigin}`,
      `-var=stripe_secret_key_version=${apiVersion}`,
      `-var=stripe_webhook_secret_version=${webhookVersion}`,
    ],
    { stdio: 'inherit' }
  );
  await appendFile(
    process.env.GITHUB_ENV,
    [
      'TF_VAR_billing_enabled=true',
      'TF_VAR_stripe_real_e2e=true',
      'TF_VAR_dendrite_usage_charging_enabled=true',
      `TF_VAR_public_billing_origin=${billingOrigin}`,
      `TF_VAR_stripe_secret_key_version=${apiVersion}`,
      `TF_VAR_stripe_webhook_secret_version=${webhookVersion}`,
      '',
    ].join('\n')
  );
} else {
  throw new Error('Expected provision, prepare or cleanup.');
}

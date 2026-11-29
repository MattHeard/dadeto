import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const { ENVIRONMENT, GOOGLE_PROJECT, REGION, STRIPE_CLI } = process.env;
if (
  !/^t-[a-f0-9]{8}$/.test(ENVIRONMENT ?? '') ||
  !GOOGLE_PROJECT ||
  !REGION ||
  !STRIPE_CLI
) {
  throw new Error('A temporary GCP environment and Stripe CLI are required.');
}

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

async function waitForCreditEvent(key, intentId) {
  const token = capture('gcloud', ['auth', 'print-access-token']);
  const eventsUrl = `https://firestore.googleapis.com/v1/projects/${GOOGLE_PROJECT}/databases/${ENVIRONMENT}/documents/payment-events`;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const events = await stripeRequest(
      key,
      'events?type=payment_intent.succeeded&limit=10'
    );
    const event = events.data.find(item => item.data.object.id === intentId);
    if (event) {
      const response = await fetch(`${eventsUrl}/${event.id}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) {
        const entry = await response.json();
        if (entry.fields.status.stringValue === 'applied') return;
      } else if (response.status !== 404) {
        throw new Error(
          `Firestore verification returned HTTP ${response.status}.`
        );
      }
    }
    await setTimeout(5000);
  }
  throw new Error(
    'The Stripe payment webhook did not apply credits to the temporary database.'
  );
}

const profile = await mkdtemp(join(tmpdir(), 'dadeto-stripe-'));
let key;
let webhookId;
try {
  const env = { ...process.env };
  delete env.STRIPE_API_KEY;
  const output = capture(
    STRIPE_CLI,
    [
      'sandbox',
      'create',
      '--non-interactive',
      '--email',
      'github-actions@users.noreply.github.com',
      '--config',
      join(profile, 'config.toml'),
    ],
    { env }
  );
  try {
    key = JSON.parse(output.match(/\{[\s\S]*?\}/)?.[0] ?? '{}').secret_key;
  } catch {
    throw new Error('Stripe CLI did not return valid sandbox credentials.');
  }
  if (!/^(rkcs|sk)_test_/.test(key ?? '')) {
    throw new Error('Stripe did not issue a sandbox API key.');
  }

  const webhookUrl = capture('gcloud', [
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
  const webhook = await stripeRequest(key, 'webhook_endpoints', 'POST', {
    url: webhookUrl,
    'enabled_events[]': 'payment_intent.succeeded',
  });
  webhookId = webhook.id;
  if (
    webhook.livemode !== false ||
    !webhookId ||
    !webhook.secret?.startsWith('whsec_')
  ) {
    throw new Error(
      'Stripe did not create a sandbox webhook with a signing secret.'
    );
  }

  const apiVersion = addSecretVersion(
    `dadeto-stripe-secret-key-${ENVIRONMENT}`,
    key
  );
  const webhookVersion = addSecretVersion(
    `dadeto-stripe-webhook-secret-${ENVIRONMENT}`,
    webhook.secret
  );
  execFileSync(
    'terraform',
    [
      'apply',
      '-input=false',
      '-auto-approve',
      '-lock-timeout=5m',
      `-var=stripe_secret_key_version=${apiVersion}`,
      `-var=stripe_webhook_secret_version=${webhookVersion}`,
    ],
    { stdio: 'inherit' }
  );

  const session = await stripeRequest(key, 'checkout/sessions', 'POST', {
    mode: 'payment',
    success_url: 'https://mattheard.net/',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][product_data][name]': 'Dadeto test credits',
    'line_items[0][price_data][unit_amount]': '100',
    'line_items[0][quantity]': '1',
  });
  await stripeRequest(
    key,
    `checkout/sessions/${session.id}/expire`,
    'POST',
    {}
  );

  const intent = await stripeRequest(key, 'payment_intents', 'POST', {
    amount: '100',
    currency: 'usd',
    'payment_method_types[]': 'card',
    payment_method: 'pm_card_visa',
    confirm: 'true',
    'metadata[api_key_uuid]': randomUUID(),
    'metadata[credit_amount]': '1',
  });
  if (intent.status !== 'succeeded' || intent.livemode !== false) {
    throw new Error('The test payment did not succeed.');
  }
  await waitForCreditEvent(key, intent.id);
  const refund = await stripeRequest(key, 'refunds', 'POST', {
    payment_intent: intent.id,
  });
  if (refund.status !== 'succeeded' || refund.livemode !== false) {
    throw new Error('The test refund did not succeed.');
  }
  console.log(
    'Stripe sandbox checkout creation, payment webhook credit, and Stripe refund passed.'
  );
} finally {
  try {
    if (webhookId)
      await stripeRequest(key, `webhook_endpoints/${webhookId}`, 'DELETE');
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
}

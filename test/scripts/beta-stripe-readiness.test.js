import { readFileSync } from 'node:fs';
import { jest } from '@jest/globals';
import { runInNewContext } from 'node:vm';

const source = readFileSync(
  new URL('../../scripts/gcp-stripe-live-readiness.js', import.meta.url),
  'utf8'
);
const url = 'https://example.invalid/payments';
const endpoint = {
  livemode: true,
  status: 'enabled',
  url: `${url}/`,
  ['enabled_events']: ['*'],
};
it.each([
  [[endpoint], 'configured'],
  [[], 'destination_mismatch'],
  [[endpoint, endpoint], 'destination_mismatch'],
  [[{ ...endpoint, livemode: false }], 'destination_mismatch'],
  [[{ ...endpoint, status: 'disabled' }], 'destination_mismatch'],
  [
    [{ ...endpoint, ['enabled_events']: ['checkout.session.completed'] }],
    'missing_events',
  ],
  [null, 'http_403'],
])('returns sanitized webhook readiness for %j', async (data, expected) => {
  const log = jest.fn();
  const process = {
    env: {
      STRIPE_SECRET_KEY: 'rk_live_fixture_only',
      EXPECTED_WEBHOOK_URL: url,
    },
  };
  const fetch = jest
    .fn()
    .mockResolvedValueOnce({
      headers: { get: () => null },
      status: 200,
      ok: true,
      json: async () => ({
        id: 'acct_1U9HlaCiGIRbTbKP',
        ['charges_enabled']: true,
      }),
    })
    .mockResolvedValueOnce({
      status: data ? 200 : 403,
      ok: Boolean(data),
      json: async () => ({ data }),
    });
  await runInNewContext(`(async()=>{${source}})()`, {
    process,
    fetch,
    AbortSignal,
    console: { log },
  });
  expect(JSON.parse(log.mock.calls[0][0]).webhookStatus).toBe(expected);
  expect(JSON.stringify(log.mock.calls)).not.toContain('rk_live_');
  expect(JSON.stringify(log.mock.calls)).not.toContain(url);
});

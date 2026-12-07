import { expect, it, jest } from '@jest/globals';
import { withBillingCors } from '../../../src/cloud/billing/http-cors.js';

const testOrigin = 'http://10.132.0.8';
const environment = {
  DENDRITE_ENVIRONMENT: 't-c0ffee00',
  PLAYWRIGHT_ORIGIN: testOrigin,
};

/**
 * Create a response that records the headers and preflight status.
 * @returns {object} CORS middleware response fixture.
 */
function responseFixture() {
  const headers = new Map();
  const response = {
    getHeader: name => headers.get(name.toLowerCase()),
    setHeader: (name, value) => headers.set(name.toLowerCase(), value),
    status: jest.fn(() => response),
    send: jest.fn(),
  };
  return response;
}

it('answers an allowed Checkout preflight before invoking application logic', async () => {
  const application = jest.fn();
  const handle = withBillingCors(application, ['POST'], environment);
  const response = responseFixture();
  await handle(
    { method: 'OPTIONS', headers: { origin: testOrigin } },
    response
  );

  expect(response.status).toHaveBeenCalledWith(204);
  expect(response.getHeader('Access-Control-Allow-Origin')).toBe(testOrigin);
  expect(response.getHeader('Access-Control-Allow-Methods')).toBe('POST');
  expect(response.getHeader('Access-Control-Allow-Headers')).toContain(
    'Idempotency-Key'
  );
  expect(application).not.toHaveBeenCalled();
});

it('preserves actual billing responses and withholds CORS from unapproved sites', async () => {
  const application = jest.fn(async (_request, response) => {
    response.status(503).send('billing_disabled');
  });
  const handle = withBillingCors(application, ['POST'], environment);
  const allowed = responseFixture();
  const other = responseFixture();
  await handle({ method: 'POST', headers: { origin: testOrigin } }, allowed);
  await handle(
    { method: 'POST', headers: { origin: 'https://other.invalid' } },
    other
  );

  expect(allowed.status).toHaveBeenCalledWith(503);
  expect(allowed.getHeader('Access-Control-Allow-Origin')).toBe(testOrigin);
  expect(other.getHeader('Access-Control-Allow-Origin')).toBeUndefined();
});

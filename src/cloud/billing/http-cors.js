import cors from 'cors';
import { getAllowedOrigins } from '../cors-config.js';

/**
 * Apply browser CORS before authentication and purchase availability checks.
 * @param {(request: any, response: any) => Promise<void>} handler Existing Cloud Function HTTP handler.
 * @param {string[]} methods Supported methods.
 * @param {Record<string, unknown>} environment Runtime environment.
 * @returns {(request: any, response: any) => Promise<void>} Cloud Function HTTP handler.
 */
export function withBillingCors(handler, methods, environment) {
  const middleware = cors({
    origin: getAllowedOrigins(environment),
    methods,
    preflightContinue: true,
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'],
  });
  return async (request, response) => {
    await new Promise((resolve, reject) => {
      middleware(request, response, error =>
        error ? reject(error) : resolve(undefined)
      );
    });
    if (request.method === 'OPTIONS') {
      response.status(204).send('');
      return;
    }
    await handler(request, response);
  };
}

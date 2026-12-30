import { productionOrigins } from '../../core/cloud/production-origins.js';

/**
 * @param {Record<string,unknown>|null|undefined} variables Deployment configuration.
 * @returns {{ok:true,value:string[]}|{ok:false,error:string}} Origins for the exact deployment name or a configuration error.
 */
export function parseAllowedOrigins(variables) {
  const config = variables ?? {};
  const environment = config.DENDRITE_ENVIRONMENT;
  if (typeof environment !== 'string' || !environment.trim())
    return {
      ok: false,
      error: 'DENDRITE_ENVIRONMENT is required to resolve allowed origins.',
    };
  if (environment === 'prod') return { ok: true, value: productionOrigins };
  if (!environment.startsWith('t-'))
    return {
      ok: false,
      error: `Unsupported DENDRITE_ENVIRONMENT value: ${environment}. Expected prod or t-*.`,
    };
  const origin = config.PLAYWRIGHT_ORIGIN;
  return {
    ok: true,
    value: typeof origin === 'string' && origin.length > 0 ? [origin] : [],
  };
}

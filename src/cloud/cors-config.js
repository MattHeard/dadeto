import { parseAllowedOrigins } from '../logic/boundary/cloud/cors-config.js';

/**
 * @param {Record<string,unknown>|null|undefined} variables Deployment configuration.
 * @returns {string[]} Allowed origins for cloud startup.
 */
export function getAllowedOrigins(variables) {
  const result = parseAllowedOrigins(variables);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

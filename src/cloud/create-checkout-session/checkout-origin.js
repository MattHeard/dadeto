/**
 * Return only to the configured site or the production Matt Heard storefront.
 * @param {string|undefined} environment Deployment name.
 * @param {unknown} origin Browser Origin header.
 * @param {string|undefined} fallback Configured billing origin.
 * @returns {string|undefined} Trusted return destination.
 */
export function checkoutOrigin(environment, origin, fallback) {
  if (fallback && environment === 'prod' && origin === 'https://mattheard.net')
    return 'https://mattheard.net';
  return fallback;
}

export const LOCAL_OBJECT_MINUTE_RENTAL_SEARCH_ENDPOINT =
  '/__sim/object-minute-rental-search';

/**
 * Decode the deployment configuration and locate its single page slot.
 * @param {{html: string, target: string, productionEndpoint?: unknown}} options Page and environment configuration.
 * @returns {{ok:true,html:string,placeholder:string,endpoint:string}|{ok:false,error:Error}} Parsed page or diagnostic.
 */
export function parseSearchPage({ html, target, productionEndpoint }) {
  if (target !== 'local' && target !== 'production') {
    return {
      ok: false,
      error: new Error(`Unsupported rental search build target: ${target}`),
    };
  }
  const matches = html.match(/data-search-endpoint="[^"]*"/g) ?? [];
  if (matches.length !== 1) {
    return {
      ok: false,
      error: new Error(
        'Expected exactly one rental search endpoint placeholder.'
      ),
    };
  }

  const placeholder = matches[0];
  if (target === 'local')
    return {
      ok: true,
      html,
      placeholder,
      endpoint: LOCAL_OBJECT_MINUTE_RENTAL_SEARCH_ENDPOINT,
    };
  const endpoint = productionEndpoint;
  if (typeof endpoint !== 'string' || !endpoint.trim()) {
    return {
      ok: false,
      error: new Error('Production rental search endpoint is required.'),
    };
  }
  const normalized = endpoint.trim();
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    return {
      ok: false,
      error: new Error(
        'Production rental search endpoint must be an HTTPS URL.'
      ),
    };
  }
  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: new Error(
        'Production rental search endpoint must be an HTTPS URL.'
      ),
    };
  }
  return { ok: true, html, placeholder, endpoint: normalized };
}

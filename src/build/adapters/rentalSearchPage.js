import { parseSearchPage } from '../../logic/boundary/build/object-minute-rental-search-endpoint.js';
import { renderSearchPage } from '../../logic/core/build/object-minute-rental-search-endpoint.js';
export { LOCAL_OBJECT_MINUTE_RENTAL_SEARCH_ENDPOINT } from '../../logic/boundary/build/object-minute-rental-search-endpoint.js';

/**
 * Apply the deployment-selected endpoint to the rental search page.
 * @param {Parameters<typeof parseSearchPage>[0]} options Deployment inputs.
 * @returns {string} Configured page.
 */
export function renderObjectMinuteRentalSearchEndpoint(options) {
  const page = parseSearchPage(options);
  if (!page.ok) throw page.error;
  return renderSearchPage(page);
}

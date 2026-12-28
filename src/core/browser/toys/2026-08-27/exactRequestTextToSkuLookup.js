import { fulfillmentBoundary } from '../2026-08-22/fulfillmentResult.js';
import { exactLookup } from '../../../object-minute-rental-search/request/index.js';

/**
 * @param {string} input JSON request.
 * @returns {string} JSON lookup result.
 */
export function exactRequestTextToSkuLookup(input) {
  return fulfillmentBoundary(input, /** @type {any} */ ('matched'), request =>
    JSON.stringify(exactLookup(request))
  );
}

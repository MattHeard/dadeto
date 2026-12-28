/**
 * Strip credentials, query parameters and fragments from an error report URL.
 * @param {string} rawUrl Untrusted URL text.
 * @returns {string} Origin and path, or an empty string for invalid input.
 */
export function sanitizeUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return `${url.origin}${url.pathname}`;
  } catch {
    return '';
  }
}

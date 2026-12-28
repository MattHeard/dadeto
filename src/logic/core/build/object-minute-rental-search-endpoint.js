/**
 * Embed a validated search URL in its unique placeholder.
 * @param {{html:string,placeholder:string,endpoint:string}} page Parsed page.
 * @returns {string} Configured page markup.
 */
export function renderSearchPage({ html, placeholder, endpoint }) {
  return html.replace(
    placeholder,
    `data-search-endpoint="${escapeAttribute(endpoint)}"`
  );
}

/**
 * Escape a URL for an HTML attribute.
 * @param {string} value Attribute content.
 * @returns {string} Escaped content.
 */
function escapeAttribute(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
}

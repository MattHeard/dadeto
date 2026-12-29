/**
 * Resolve the configured list for the token instructions in a poll prompt.
 * @param {string[] | undefined} names Token sources from local configuration.
 * @returns {string[]} Configured names or the two standard sources.
 */
export function promptTokenNames(names) {
  return Array.isArray(names) && names.length > 0
    ? names
    : ['NOTION_API_KEY', 'NOTION_TOKEN'];
}

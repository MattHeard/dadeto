const EXEMPTION_MARKER = 'tautological-wrapper: allow';

/**
 * Read the name from a property key node.
 * @param {import('estree').Expression | import('estree').PrivateIdentifier} key Property key.
 * @returns {string | null} Property name when available.
 */
export function getPropertyKeyName(key) {
  if (key.type === 'Literal' && typeof key.value === 'string') {
    return key.value;
  }
  return key.type === 'Identifier' ? key.name : null;
}

/**
 * Decode the opt-out marker embedded in a source comment.
 * @param {string} text Raw comment text.
 * @returns {{exempt:boolean}} Exemption metadata.
 */
export function readComment(text) {
  return { exempt: text.includes(EXEMPTION_MARKER) };
}

// html.js - Core HTML utilities layer

// Constants for HTML structure
/**
 * Provide the HTML doctype declaration.
 * @returns {string} The doctype string.
 */
export function doctype() {
  return '<!DOCTYPE html>';
}

// Language settings
/**
 * Supported language codes.
 * @returns {{EN: string}} Mapping of language constants.
 */
export function language() {
  return {
    EN: 'en',
  };
}

// HTML tag names
/**
 * Name of the root HTML tag.
 * @returns {string} The tag name.
 */
export function htmlTagName() {
  return 'html';
}

// HTML attribute names
/**
 * Attribute names commonly used in generated markup.
 * @returns {{LANG: string, CLASS: string, ID: string}} Attribute name constants.
 */
export function attrName() {
  return {
    LANG: 'lang',
    CLASS: 'class',
    ID: 'id',
  };
}

// HTML escape replacements
/**
 * Mapping of characters to their HTML escape sequences.
 * @returns {Array<{from: RegExp, to: string}>} Replacement definitions.
 */
export function htmlEscapeReplacements() {
  return [
    { from: /&/g, to: '&amp;' },
    { from: /</g, to: '&lt;' },
    { from: />/g, to: '&gt;' },
    { from: /"/g, to: '&quot;' },
    { from: /'/g, to: '&#039;' },
  ];
}

/**
 * Join an array of strings with an empty string separator.
 * @param {Array<string>} parts The array of strings to join.
 * @returns {string} The joined string.
 */
export function join(parts) {
  return parts.join('');
}

/**
 * Character used to start an HTML tag.
 * @returns {string} The opening tag character.
 */
export function tagOpen() {
  return '<';
}

/**
 * Character used to end an HTML tag.
 * @returns {string} The closing tag character.
 */
export function tagClose() {
  return '>';
}

/**
 * Whitespace character used when building tags.
 * @returns {string} A single space.
 */
export function space() {
  return ' ';
}

/**
 * Slash character for self-closing tags.
 * @returns {string} The slash character.
 */
export function slash() {
  return '/';
}

/**
 * Equals sign used in attribute pairs.
 * @returns {string} The equals character.
 */
export function equals() {
  return '=';
}

/**
 * Quote character used around attribute values.
 * @returns {string} The double quote character.
 */
export function quote() {
  return '"';
}

/**
 * Get the parts that make up an opening HTML tag.
 * @param {string} name The HTML tag name.
 * @param {string} attributes The HTML attributes as a string.
 * @returns {Array<string>} Array of tag parts.
 */
export function getOpeningTagParts(name, attributes) {
  if (attributes) {
    return [tagOpen(), name, space(), attributes, tagClose()];
  }
  return getTagParts(name);
}

/**
 * Build the parts of an HTML tag.
 * @param {string} name Tag name.
 * @param {boolean} [closing] Whether to build a closing tag.
 * @returns {string[]} Tag parts.
 */
function getTagParts(name, closing = false) {
  return closing
    ? [tagOpen(), slash(), name, tagClose()]
    : [tagOpen(), name, tagClose()];
}

/**
 * Create an opening HTML tag with the specified name and attributes.
 * @param {string} tagName The HTML tag name.
 * @param {string} [attributes] The HTML attributes as a string.
 * @returns {string} The opening HTML tag.
 */
export function createOpeningTag(tagName, attributes = '') {
  return join(getOpeningTagParts(tagName, attributes));
}

/**
 * Get the parts that make up a closing HTML tag.
 * @param {string} name The HTML tag name.
 * @returns {Array<string>} Array of tag parts.
 */
export function getClosingTagParts(name) {
  return getTagParts(name, true);
}

/**
 * Create a closing HTML tag with the specified name.
 * @param {string} tagName The HTML tag name.
 * @returns {string} The closing HTML tag.
 */
export function createClosingTag(tagName) {
  return join(getClosingTagParts(tagName));
}

/**
 * Create an HTML tag with the specified name, attributes, and content.
 * @param {string} tagName The HTML tag name.
 * @param {string} attributes The HTML attributes as a string.
 * @param {string} content The content to place inside the tag.
 * @returns {string} The complete HTML tag.
 */
export function createTag(tagName, attributes, content) {
  const openingTag = createOpeningTag(tagName, attributes);
  const closingTag = createClosingTag(tagName);
  const tagParts = [openingTag, content, closingTag];
  return join(tagParts);
}

/**
 * Get the parts of an HTML attribute name-value pair.
 * @param {string} attrName The attribute name.
 * @param {string} attrValue The attribute value.
 * @returns {Array<string>} Array of attribute parts.
 */
export function getAttrPairParts(attrName, attrValue) {
  return [attrName, equals(), quote(), attrValue, quote()];
}

/**
 * Create an HTML attribute name-value pair.
 * @param {string} attrName The attribute name.
 * @param {string} attrValue The attribute value.
 * @returns {string} Formatted attribute string.
 */
export function createAttrPair(attrName, attrValue) {
  const attrParts = getAttrPairParts(attrName, attrValue);
  return join(attrParts);
}

/**
 * Apply a single HTML escape replacement.
 * @param {string} text The text to process.
 * @param {{from: RegExp, to: string}} replacement The replacement definition.
 * @returns {string} Text with the replacement applied.
 */
export function applyHtmlEscapeReplacement(text, replacement) {
  const { from, to } = replacement;
  return text.replace(from, to);
}

/**
 * Apply all HTML escape replacements.
 * @param {string} text The text to process.
 * @param {Array<{from: RegExp, to: string}>} replacements Replacement definitions.
 * @returns {string} Text with all replacements applied.
 */
export function applyAllHtmlEscapeReplacements(text, replacements) {
  return replacements.reduce(applyHtmlEscapeReplacement, text);
}

/**
 * Create the HTML tag with language attribute.
 * @param {string} content The content to wrap in the HTML tag.
 * @returns {string} The HTML tag with content.
 */
export function createHtmlTag(content) {
  const langAttr = createAttrPair(attrName().LANG, language().EN);
  return createTag(htmlTagName(), langAttr, content);
}

/**
 * Wrap content in HTML structure.
 * @param {string} content The content to wrap.
 * @returns {string} The complete HTML document.
 */
export function wrapHtml(content) {
  const htmlTag = createHtmlTag(content);
  return join([doctype(), htmlTag]);
}

/**
 * Bundle the HTML helpers for the non-core adapter.
 * @returns {{
 *   doctype: typeof doctype,
 *   language: typeof language,
 *   htmlTagName: typeof htmlTagName,
 *   attrName: typeof attrName,
 *   htmlEscapeReplacements: typeof htmlEscapeReplacements,
 *   join: typeof join,
 *   tagOpen: typeof tagOpen,
 *   tagClose: typeof tagClose,
 *   space: typeof space,
 *   slash: typeof slash,
 *   equals: typeof equals,
 *   quote: typeof quote,
 *   getOpeningTagParts: typeof getOpeningTagParts,
 *   createOpeningTag: typeof createOpeningTag,
 *   getClosingTagParts: typeof getClosingTagParts,
 *   createClosingTag: typeof createClosingTag,
 *   createTag: typeof createTag,
 *   getAttrPairParts: typeof getAttrPairParts,
 *   createAttrPair: typeof createAttrPair,
 *   applyHtmlEscapeReplacement: typeof applyHtmlEscapeReplacement,
 *   applyAllHtmlEscapeReplacements: typeof applyAllHtmlEscapeReplacements,
 *   createHtmlTag: typeof createHtmlTag,
 *   wrapHtml: typeof wrapHtml,
 * }} HTML helper handle.
 */
export function createHtmlHandle() {
  return {
    doctype,
    language,
    htmlTagName,
    attrName,
    htmlEscapeReplacements,
    join,
    tagOpen,
    tagClose,
    space,
    slash,
    equals,
    quote,
    getOpeningTagParts,
    createOpeningTag,
    getClosingTagParts,
    createClosingTag,
    createTag,
    getAttrPairParts,
    createAttrPair,
    applyHtmlEscapeReplacement,
    applyAllHtmlEscapeReplacements,
    createHtmlTag,
    wrapHtml,
  };
}

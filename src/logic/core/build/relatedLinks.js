import { createLabeledSection } from './pageLayout.js';
/** @typedef {import('./postTypes.js').LinksEntry} LinksEntry */
/** @typedef {{type?: string, url: string, title: string, author: string, source: string, quote: string}} EscapedLink */

const DEFAULT_RELATED_LINK_ATTRS = 'target="_blank" rel="noopener"';

/**
 * Prepend a prefix if the value exists.
 * @param {string} prefix - Prefix text.
 * @param {string|undefined} value - Value text.
 * @returns {string|undefined} Prefixed string or undefined.
 */
function prefixIfPresent(prefix, value) {
  if (value) {
    return `${prefix}${value}`;
  }
  return undefined;
}

/**
 * Format a link title depending on its type.
 * @param {string|undefined} type - Link type identifier.
 * @param {string} title - Link title.
 * @returns {string} Formatted title string.
 */
function formatTitleByType(type, title) {
  /** @type {Record<string, ((value: string) => string)|undefined>} */
  const formatters = {
    book: t => `<em>_${t}_</em>`,
    microblog: t => `"${t}"`,
    article: t => `"${t}"`,
    report: t => `"${t}"`,
  };
  /** @type {(value: string) => string} */
  let formatter;
  if (type && formatters[type]) {
    formatter = formatters[type];
  } else {
    formatter = t => t;
  }
  return formatter(title);
}

/**
 * Format the basic `<a>` element for a related link.
 * @param {string|undefined} type - Link type.
 * @param {string} url - URL for the link.
 * @param {string} title - Link title.
 * @returns {string} HTML anchor element.
 */
function formatBaseLink(type, url, title) {
  const formattedTitle = formatTitleByType(type, title);
  return `<a href="${url}" ${DEFAULT_RELATED_LINK_ATTRS}>${formattedTitle}</a>`;
}

/**
 * Wrap a value with prefix and suffix when present.
 * @param {string} prefix - Prefix text.
 * @param {string|undefined} value - Value text.
 * @param {string} suffix - Suffix text.
 * @returns {string|undefined} Wrapped string or undefined.
 */
function wrapIfPresent(prefix, value, suffix) {
  if (value) {
    return prefix + value + suffix;
  }
  return undefined;
}

/**
 * Build all parts of a related link list item.
 * @param {string} baseLink - Base anchor element.
 * @param {{author?:string, source?:string, quote?:string}} root0 - Link metadata.
 * @returns {Array<string|undefined>} Array of link parts.
 */
function createLinkParts(baseLink, { author, source, quote }) {
  return [
    baseLink,
    prefixIfPresent(' by ', author),
    prefixIfPresent(', ', source),
    wrapIfPresent(' ("', quote, '")'),
  ];
}

/**
 * Combine link parts into an HTML list item.
 * @param {string} baseLink - Base anchor element.
 * @param {{author?: string, source?: string, quote?: string}} meta - Link metadata.
 * @returns {string} HTML list item string.
 */
function composeLinkParts(baseLink, meta) {
  const parts = createLinkParts(baseLink, meta);
  return `<li>${parts.join('')}</li>`;
}

/**
 * Format a related link object into an HTML list item.
 * @param {EscapedLink} link - The related link data.
 * @returns {string} HTML list item string.
 */
function formatRelatedLink(link) {
  const baseLink = formatBaseLink(link.type, link.url, link.title);
  return composeLinkParts(baseLink, link);
}

/**
 * Render one normalized related-links entry.
 * @param {LinksEntry} entry - Normalized links entry.
 * @param {(link: import('./postTypes.js').RelatedLink) => EscapedLink} escapeLink Encode link fields before interpolation.
 * @returns {string} Rendered links section HTML.
 */
export function renderLinksEntry(entry, escapeLink) {
  const linksList = entry.content
    .map(link => formatRelatedLink(escapeLink(link)))
    .join('');
  return createLabeledSection({
    label: 'links',
    valueHTML: `<ul class="related-links">${linksList}</ul>`,
  });
}

import { escapeHtml } from './html.js';
/** @typedef {import('../../core/build/postTypes.js').RelatedLink} RelatedLink */

/**
 * Read authored tags, treating empty or malformed lists as absent.
 * @param {Pick<import('../../core/build/postTypes.js').Post,'tags'>} post Authored metadata.
 * @returns {string[]} Tags for display and class names.
 */
export function readTags(post) {
  if (Array.isArray(post.tags) && post.tags.length > 0) return post.tags;
  return [];
}

/**
 * Escape user provided link fields.
 * @param {RelatedLink} link - Raw link information.
 * @returns {import('../../core/build/relatedLinks.js').EscapedLink} Link with escaped fields.
 */
export function escapeRelatedLinkFields(link) {
  return {
    type: link.type,
    url: escapeRelatedLinkField(link, 'url'),
    title: escapeRelatedLinkField(link, 'title'),
    author: escapeRelatedLinkField(link, 'author'),
    source: escapeRelatedLinkField(link, 'source'),
    quote: escapeRelatedLinkField(link, 'quote'),
  };
}

/**
 * Preserve legacy falsy normalization and getter read semantics for one field.
 * @param {RelatedLink} link Raw link information.
 * @param {'url'|'title'|'author'|'source'|'quote'} field Metadata field.
 * @returns {string} Escaped metadata or the legacy empty default.
 */
function escapeRelatedLinkField(link, field) {
  if (link[field]) return escapeHtml(link[field]);
  return '';
}

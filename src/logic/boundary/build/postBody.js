import { hasToy } from '../../core/build/toyControls.js';

/** @typedef {import('../../core/build/postTypes.js').Post} Post */
/** @typedef {import('../../core/build/postTypes.js').ContentInput} ContentInput */
/** @typedef {import('../../core/build/postTypes.js').BodyEntry} BodyEntry */
/** @typedef {import('../../core/build/postTypes.js').TextValue} TextValue */
/** @typedef {import('../../core/build/postTypes.js').RelatedLink} RelatedLink */

/** @typedef {{ok: false, error: {kind: 'type'|'configuration', message: string}}} BodyFailure */

/**
 * Describe a rejected post without throwing inside a parser.
 * @param {BodyFailure['error']['kind']} kind Error category.
 * @param {string} message Author-facing diagnostic.
 * @returns {BodyFailure} Rejected body or links.
 */
function bodyFailure(kind, message) {
  return { ok: false, error: { kind, message } };
}

/**
 * Decode a links payload at the point where it is used.
 * @param {RelatedLink[] | undefined} value Authored links.
 * @returns {{ok:true, value:[RelatedLink, ...RelatedLink[]]} | BodyFailure} Nonempty links or a type failure.
 */
export function parseLinks(value) {
  if (Array.isArray(value) && value.length > 0) {
    return {
      ok: true,
      value: /** @type {[RelatedLink, ...RelatedLink[]]} */ (value),
    };
  }
  return bodyFailure('type', 'Links body entry must contain a non-empty array');
}

/**
 * Get the content array from a post, defaulting to an empty array.
 * @param {Post} post - Blog post.
 * @returns {ContentInput[]} Content array.
 */
function getContentArray(post) {
  return post.content || [];
}

/**
 * Normalize a post's visible body into one ordered sequence.
 * @param {Post} post - Blog post.
 * @returns {{ok:true,value:BodyEntry[]} | BodyFailure} Ordered body entries.
 */
export function parsePostBody(post) {
  const content = getContentArray(post);
  if (!Array.isArray(content)) {
    return bodyFailure('type', 'Post content must be an array');
  }

  /** @type {BodyEntry[]} */
  const legacyEntries = [];
  if (post.illustration)
    legacyEntries.push({ type: 'illustration', content: post.illustration });
  if (post.audio) legacyEntries.push({ type: 'audio', content: post.audio });
  if (post.youtube)
    legacyEntries.push({ type: 'video', content: post.youtube });
  const entries = content.map(item =>
    typeof item === 'object' && item !== null
      ? item
      : normalizeContentItem(item)
  );
  const body = [...legacyEntries, ...entries];

  if (parseLinks(post.relatedLinks).ok) {
    const links = parseLinks(post.relatedLinks);
    if (links.ok) body.push({ type: 'links', content: links.value });
  }

  const toyMarkers = body.filter(entry => entry.type === 'toy');
  if (toyMarkers.length > 1) {
    return bodyFailure(
      'configuration',
      'A post may contain at most one toy marker'
    );
  }
  if (toyMarkers.length > 0 && !hasToy(post)) {
    return bodyFailure(
      'configuration',
      'A toy marker requires a configured post toy'
    );
  }
  if (hasToy(post) && toyMarkers.length === 0) {
    const linksIndex = body.findIndex(entry => entry.type === 'links');
    body.splice(linksIndex === -1 ? body.length : linksIndex, 0, {
      type: 'toy',
    });
  }

  for (const entry of body) {
    if (typeof entry.type !== 'string') {
      return bodyFailure(
        'type',
        'Every post body entry must have a type; renderer is not a function'
      );
    }
  }
  return { ok: true, value: body };
}

/**
 * Normalize primitive legacy text after object entries have been selected.
 * @param {TextValue} content Authored primitive content.
 * @returns {{type: 'text', content: TextValue}} Ordered text entry.
 */
function normalizeContentItem(content) {
  return { type: 'text', content };
}

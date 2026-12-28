import { CLASS, createLabeledSection } from './pageLayout.js';
/** @typedef {import('./postTypes.js').Post} Post */
/** @typedef {import('./postTypes.js').Illustration} Illustration */
/** @typedef {import('./postTypes.js').Audio} Audio */
/** @typedef {import('./postTypes.js').Video} Video */
/** @typedef {import('./postTypes.js').MediaEntry} MediaEntry */

/** @typedef {(text: string) => string} EscapeHtml */

/**
 * Format one illustration with its publication date as the fallback file name.
 * @param {Post & {illustration:Illustration}} post Illustrated post.
 * @param {EscapeHtml} escapeHtml Attribute encoder.
 * @returns {string} Image markup.
 */
function image(post, escapeHtml) {
  const { fileName, fileType, altText } = post.illustration;
  const src = `${fileName || post.publicationDate}.${fileType}`;
  return `<img loading="lazy" src="${src}" alt="${escapeHtml(altText)}"/>`;
}

/**
 * Format a recording from its publication date and file type.
 * @param {Post & {audio:Audio}} post Recorded post.
 * @returns {string} Audio markup.
 */
function recording(post) {
  const audioSrc = `${post.publicationDate}.${post.audio.fileType}`;
  return `<audio class="${CLASS.VALUE}" controls><source src="${audioSrc}"></audio>`;
}

/**
 * Format a video player with an escaped title.
 * @param {Post & {youtube:Video}} post Video post.
 * @param {EscapeHtml} escapeHtml Attribute encoder.
 * @returns {string} Embedded player markup.
 */
function player(post, escapeHtml) {
  const { id, timestamp, title } = post.youtube;
  return `<p class="${
    CLASS.VALUE
  }"><iframe height="300px" width="100%" src="https://www.youtube.com/embed/${id}?start=${timestamp}" title="${escapeHtml(
    title || ''
  )}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" loading="lazy" allowfullscreen></iframe></p>`;
}

/**
 * Render one normalized media entry.
 * @param {MediaEntry} entry - Normalized media entry.
 * @param {Post} post - Blog post.
 * @param {EscapeHtml} escapeHtml Encode attribute text.
 * @returns {string} Rendered media section HTML.
 */
export function renderMediaEntry(entry, post, escapeHtml) {
  if (entry.type === 'illustration') {
    const valueHTML = image(
      { ...post, illustration: entry.content },
      escapeHtml
    );
    return createLabeledSection({
      label: 'illus',
      valueHTML,
      keyExtraClasses: CLASS.MEDIA,
    });
  }
  const audio = entry.type === 'audio';
  const valueHTML = audio
    ? recording({ ...post, audio: entry.content })
    : player({ ...post, youtube: entry.content }, escapeHtml);
  return createLabeledSection({
    label: audio ? 'audio' : 'video',
    valueHTML,
    wrapValueDiv: false,
    keyExtraClasses: CLASS.MEDIA,
  });
}

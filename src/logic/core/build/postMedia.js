import { CLASS, createLabeledSection } from './pageLayout.js';
/** @typedef {import('./postTypes.js').Post} Post */
/** @typedef {import('./postTypes.js').Illustration} Illustration */
/** @typedef {import('./postTypes.js').Audio} Audio */
/** @typedef {import('./postTypes.js').Video} Video */
/** @typedef {import('./postTypes.js').MediaEntry} MediaEntry */

/** @typedef {(text: string) => string} EscapeHtml */
/**
 * @template T
 * @typedef {{label: string, content: (post: T, escapeHtml: EscapeHtml) => string, wrapValueDiv?: boolean, keyExtraClasses: string}} MediaSection
 */
/** @type {[MediaSection<Post & {illustration: Illustration}>, MediaSection<Post & {audio: Audio}>, MediaSection<Post & {youtube: Video}>]} */
const MEDIA_SECTIONS_CONFIG = [
  {
    label: 'illus',
    content: (post, escapeHtml) => {
      const { fileName, fileType, altText } = post.illustration;
      const src = `${fileName || post.publicationDate}.${fileType}`;
      return `<img loading="lazy" src="${src}" alt="${escapeHtml(altText)}"/>`;
    },
    keyExtraClasses: CLASS.MEDIA,
  },
  {
    label: 'audio',
    content: post => {
      const audioSrc = `${post.publicationDate}.${post.audio.fileType}`;
      return `<audio class="${CLASS.VALUE}" controls><source src="${audioSrc}"></audio>`;
    },
    wrapValueDiv: false, // The <audio> tag itself serves as the value container
    keyExtraClasses: CLASS.MEDIA,
  },
  {
    label: 'video',
    content: (post, escapeHtml) => {
      const { id, timestamp, title } = post.youtube;
      return `<p class="${
        CLASS.VALUE
      }"><iframe height="300px" width="100%" src="https://www.youtube.com/embed/${id}?start=${timestamp}" title="${escapeHtml(
        title || ''
      )}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" loading="lazy" allowfullscreen></iframe></p>`;
    },
    wrapValueDiv: false, // The <p> tag is already included in the content
    keyExtraClasses: CLASS.MEDIA,
  },
];

/**
 * Render one normalized media entry.
 * @param {MediaEntry} entry - Normalized media entry.
 * @param {Post} post - Blog post.
 * @param {EscapeHtml} escapeHtml Encode attribute text.
 * @returns {string} Rendered media section HTML.
 */
export function renderMediaEntry(entry, post, escapeHtml) {
  if (entry.type === 'illustration') {
    return renderMediaSection(
      MEDIA_SECTIONS_CONFIG[0],
      {
        ...post,
        illustration: entry.content,
      },
      escapeHtml
    );
  }
  if (entry.type === 'audio') {
    return renderMediaSection(
      MEDIA_SECTIONS_CONFIG[1],
      {
        ...post,
        audio: entry.content,
      },
      escapeHtml
    );
  }
  return renderMediaSection(
    MEDIA_SECTIONS_CONFIG[2],
    {
      ...post,
      youtube: entry.content,
    },
    escapeHtml
  );
}

/**
 * Apply a media renderer to the matching typed post payload.
 * @template T
 * @param {MediaSection<T>} section Media presentation.
 * @param {T} mediaPost Post with the selected media payload.
 * @param {EscapeHtml} escapeHtml Encode attribute text.
 * @returns {string} Labeled media HTML.
 */
function renderMediaSection(section, mediaPost, escapeHtml) {
  return createLabeledSection({
    label: section.label,
    valueHTML: section.content(mediaPost, escapeHtml),
    wrapValueDiv: section.wrapValueDiv !== false,
    keyExtraClasses: section.keyExtraClasses,
  });
}

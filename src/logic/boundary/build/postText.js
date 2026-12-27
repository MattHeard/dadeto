import { escapeHtml } from './html.js';
/** @typedef {import('../../core/build/postTypes.js').ManualEntry} ManualEntry */
/** @typedef {import('../../core/build/postText.js').ManualBody} ManualBody */

/**
 * Preserve authored paragraph markup and order.
 * @param {string|string[]} content Text or paragraphs.
 * @returns {string[]} Ordered paragraphs.
 */
function paragraphs(content) {
  if (Array.isArray(content)) return content;
  return [content];
}

/**
 * Prefer an external source over inline markdown and legacy paragraphs.
 * @param {ManualEntry} manual Authored manual.
 * @returns {ManualBody} Display payload.
 */
function parseManualBody(manual) {
  if (typeof manual.src === 'string')
    return { kind: 'remote', src: escapeHtml(manual.src) };
  if (typeof manual.markdown === 'string')
    return { kind: 'markdown', markdown: escapeHtml(manual.markdown) };
  return { kind: 'paragraphs', content: paragraphs(manual.content || []) };
}

/**
 * Normalize text and escape manual metadata for display.
 * @param {import('../../core/build/postTypes.js').TextEntry} entry Authored text.
 * @returns {import('../../core/build/postText.js').DisplayText} Display entry.
 */
export function parsePostText(entry) {
  if (entry.type === 'quote')
    return { type: 'quote', content: paragraphs(entry.content) };
  if (entry.type !== 'manual') return entry;
  const manual = entry;
  let manualId = 'manual';
  if (typeof manual.id === 'string' && manual.id) {
    manualId = manual.id;
  }
  const escapedManualId = escapeHtml(manualId);
  let title = 'User manual';
  if (typeof manual.title === 'string' && manual.title) {
    title = manual.title;
  }
  title = escapeHtml(title);

  return {
    type: 'manual',
    id: manualId,
    escapedId: escapedManualId,
    title,
    body: parseManualBody(manual),
  };
}

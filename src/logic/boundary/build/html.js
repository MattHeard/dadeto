import {
  applyAllHtmlEscapeReplacements,
  htmlEscapeReplacements,
} from '../../core/build/html.js';

/**
 * Escapes HTML special characters to prevent XSS attacks.
 * @param {unknown} text The text to escape.
 * @returns {string} HTML-escaped text.
 */
export function escapeHtml(text) {
  const safeText = text ?? '';
  return applyAllHtmlEscapeReplacements(
    String(safeText),
    htmlEscapeReplacements()
  );
}

import { CLASS, createDiv, createPair } from './pageLayout.js';
/** @typedef {import('./postTypes.js').TextValue} TextValue */
/** @typedef {{kind:'remote', src:string}|{kind:'markdown',markdown:string}|{kind:'paragraphs',content:string[]}} ManualBody */
/** @typedef {{type:'manual',id:string,escapedId:string,title:string,body:ManualBody}} Manual */
/** @typedef {Manual|{type:'quote',content:string[]}|{type:'text',content:TextValue}} DisplayText */

/**
 * Wrap a string or array of strings in paragraph tags.
 * @param {string[]} content - Text or an array of text paragraphs.
 * @returns {string} HTML string containing one or more <p> elements.
 */
function createParagraphs(content) {
  return content.map(para => `<p>${para}</p>`).join('');
}

/**
 * Create a blockquote element containing the provided text content.
 * @param {string[]} content - Text or paragraphs for the blockquote.
 * @returns {string} HTML blockquote element.
 */
function createBlockquote(content) {
  return `<blockquote class="${CLASS.VALUE}">${BLOCKQUOTE_CORNERS}${createParagraphs(content)}</blockquote>`;
}

const BLOCKQUOTE_CORNERS = `<div class="corner corner-tl"><div class="h-line"></div><div class="v-line"></div></div><div class="corner corner-tr"><div class="h-line"></div><div class="v-line"></div></div><div class="corner corner-bl"><div class="h-line"></div><div class="v-line"></div></div><div class="corner corner-br"><div class="h-line"></div><div class="v-line"></div></div>`;
/**
 * Build the inline script that wires up a manual block's show/hide controls.
 * @param {string} manualId - Stable manual block identifier.
 * @returns {string} Inline module script.
 */
function createManualToggleScript(manualId) {
  const manualIdLiteral = JSON.stringify(manualId);
  return `<script type="module">import { initializeManual } from '/core/browser/manual.js';const manual=document.getElementById(${manualIdLiteral});if(manual){initializeManual(manual,globalThis.fetch.bind(globalThis));}</script>`;
}

/**
 * Render text-like entries using their declared payload contracts.
 * @param {DisplayText} normalizedContent Typed text, quotation or manual.
 * @returns {string} Rendered HTML.
 */
function renderValueDiv(normalizedContent) {
  if (normalizedContent.type === 'manual') {
    return createManualBlock(normalizedContent);
  }
  if (normalizedContent.type === 'quote') {
    return createBlockquote(normalizedContent.content);
  }
  return renderAsParagraph(normalizedContent.content);
}

/**
 * Render a collapsed, text-only manual block with show/hide links.
 * @param {Manual} manual Manual content payload.
 * @returns {string} Manual HTML.
 */
function createManualBlock(manual) {
  const { id: manualId, escapedId: escapedManualId, title, body } = manual;
  const bodyId = `${escapedManualId}-body`;
  const toggleButton = `<button type="button" class="manual-link" data-manual-toggle aria-controls="${bodyId}" aria-expanded="false">show</button>`;
  const manualScript = createManualToggleScript(manualId);

  if (body.kind === 'remote') {
    return `<div class="manual" id="${escapedManualId}" data-manual-src="${body.src}"><p class="manual-toggle">${title} <span class="manual-toggle-menu">${toggleButton}</span></p><pre class="manual-body manual-markdown" id="${bodyId}" aria-live="polite" hidden></pre>${manualScript}</div>`;
  }

  if (body.kind === 'markdown') {
    return `<div class="manual" id="${escapedManualId}"><p class="manual-toggle">${title} <span class="manual-toggle-menu">${toggleButton}</span></p><pre class="manual-body manual-markdown" id="${bodyId}" hidden>${body.markdown}</pre>${manualScript}</div>`;
  }
  const paragraphs = createParagraphs(body.content);
  return `<div class="manual" id="${escapedManualId}"><p class="manual-toggle">${title} <span class="manual-toggle-menu">${toggleButton}</span></p><div class="manual-body" id="${bodyId}" hidden>${paragraphs}</div>${manualScript}</div>`;
}

/**
 * Wrap plain text in a paragraph element.
 * @param {TextValue} content - The text content to wrap.
 * @returns {string} HTML paragraph string.
 */
function renderAsParagraph(content) {
  return `<p class="${CLASS.VALUE}">${content}</p>`;
}

/**
 * Create a content section item with exact formatting
 * @param {DisplayText} content - The normalized text entry
 * @param {boolean} isFirst - Whether this is the first content item
 * @returns {string} - Formatted content section HTML
 */
export function createContentSectionItem(content, isFirst) {
  const normalizedContent = content;
  let key = '';
  if (isFirst) {
    key = 'text';
  }
  if (normalizedContent.type === 'manual') {
    key = 'man';
  }
  const keyDiv = createDiv(CLASS.KEY, key);
  const valueDiv = renderValueDiv(normalizedContent);
  return createPair(keyDiv, valueDiv);
}

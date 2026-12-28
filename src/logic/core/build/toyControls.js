import { createDiv, createLabeledSection } from './pageLayout.js';
import { join } from './html.js';
/** @typedef {import('./postTypes.js').Post} Post */
/** @typedef {import('./postTypes.js').Toy} Toy */
/**
 * Check whether a post has a configured toy component.
 * @param {Post} post The blog post.
 * @returns {post is Post & {toy: Toy & {modulePath: string, functionName: string}}} True if a toy is configured.
 */
export function hasToy(post) {
  if (post && post.toy && post.toy.modulePath && post.toy.functionName)
    return true;
  return false;
}

// Output types for toy dropdown
/** @type {[string, string][]} */
const TOY_OUTPUT_TYPES = [
  ['text', 'Text'],
  ['pre', 'Preformatted text'],
  ['copy-to-clipboard', 'Copy to clipboard'],
  ['canvas-2d', 'Canvas'],
  ['paint', 'Paint'],
  ['graph-2d', 'Graph'],
  ['ledger-ingest', 'Ledger report'],
  ['real-hourly-wage', 'Real hourly wage'],
  ['joycon-mapping', 'Joy-Con mapping'],
  ['realtime-voice', 'Realtime voice'],
  ['tic-tac-toe', 'Tic-tac-toe'],
  ['battleship-solitaire-fleet', 'Solitaire fleet'],
  ['battleship-solitaire-clues-presenter', 'Solitaire clues'],
];

// Generic select builder for dropdowns
/**
 * Build a `<select>` element from entries.
 * @param {string} selectClass - CSS class for the select element.
 * @param {Array<[string,string]>} entries - Value/label pairs.
 * @param {string|undefined} selectedValue - Selected option value.
 * @returns {string} HTML select element.
 */
function buildSelect(selectClass, entries, selectedValue) {
  const options = entries
    .map(([value, label]) => {
      let selected = '';
      if (value === selectedValue) {
        selected = ' selected';
      }
      return `<option value="${value}"${selected}>${label}</option>`;
    })
    .join('');
  return `<span class="select-wrapper"><select class="${selectClass}" aria-label="Toy ${selectClass}">${options}</select></span>`;
}

/**
 * Build the toy output selection dropdown.
 * @param {string|undefined} selectedMethod - Default presenter key.
 * @returns {string} HTML select element.
 */
function getToyOutputSelectDropdown(selectedMethod) {
  return buildSelect('output', TOY_OUTPUT_TYPES, selectedMethod);
}

/**
 * Build the default toy output container markup.
 * @param {string|undefined} selectedMethod - Default presenter key.
 * @returns {string} HTML for the output container.
 */
function getToyOutputValueContent(selectedMethod) {
  const selectDropdown = getToyOutputSelectDropdown(selectedMethod);
  const warningParagraph = '<p>This toy requires Javascript to run.</p>';
  const outputDiv = createDiv('output warning', warningParagraph);
  return selectDropdown + outputDiv;
}

/**
 * Generate script tag to add the component
 * @param {Post & {toy: Toy}} post - The blog post
 * @returns {string} - HTML script tag
 */
function generateToyScript(post) {
  const scriptContent = `window.addComponent('${post.key}', '${post.toy.modulePath}', '${post.toy.functionName}');`;
  return `<script type="module">${scriptContent}</script>`;
}

// Unified toy UI section abstraction
/** @type {[string, string][]} */
const INPUT_METHODS = [
  ['text', 'Text'],
  ['textarea', 'Multiline text'],
  ['life-seed', 'Life seed'],
  ['file', 'CSV or text file'],
  ['number', 'Number'],
  ['real-hourly-wage', 'Real hourly wage'],
  ['kv', 'Key and value pairs'],
  ['blog-key', 'Blog key'],
  ['dendrite-story', 'Dendrite story'],
  ['dendrite-page', 'Dendrite page'],
  ['moderator-ratings', 'Moderator ratings'],
  ['keyboard-capture', 'Keyboard capture'],
  ['mobile-controls', 'Touch controls'],
  ['mosslight-keypad', 'Mosslight keypad'],
  ['gamepad-capture', 'Gamepad capture'],
  ['gamepad-button-mapper', 'Map gamepad buttons'],
  ['object-minute-asset', 'Asset details'],
  ['possession-request', 'Possession request'],
];

/**
 * Build the input dropdown for a toy
 * @param {string|undefined} defaultMethod - The configured default input method
 * @returns {string|undefined} - Selected non-text method
 */
export function getSelectedMethod(defaultMethod) {
  if (defaultMethod === 'text') {
    return undefined;
  }
  return defaultMethod;
}

/**
 * Build the input dropdown for a toy.
 * @param {string|undefined} defaultMethod - Default input method.
 * @returns {string} HTML select + input element.
 */
function buildToyInputDropdown(defaultMethod) {
  const selectedMethod = getSelectedMethod(defaultMethod);
  const dropdown = buildSelect('input', INPUT_METHODS, selectedMethod);
  return `${dropdown}<input type="text" disabled aria-label="Input value">`;
}

/** @type {{label: string, content: (defaults: {input: string|undefined, output: string|undefined}) => string}[]} */
const TOY_UI_SECTIONS_CONFIG = [
  {
    label: 'in',
    content: defaultMethods => buildToyInputDropdown(defaultMethods.input),
  },
  {
    label: '',
    content: () =>
      '<button type="button" class="toy-swap-toggle" aria-pressed="false">Swap input/output</button>' +
      '<button type="button" class="toy-focus-toggle">Focus mode</button>' +
      '<button type="submit" disabled>Submit</button>' +
      '<label class="auto-submit-label">' +
      '<input type="checkbox" class="auto-submit-checkbox" /> Auto' +
      '</label>',
  },
  {
    label: 'out',
    content: defaultMethods => getToyOutputValueContent(defaultMethods.output),
  },
];

/**
 * Retrieve the configured default input method for a post.
 * @param {Pick<Post, 'toy'>} post - The blog post.
 * @returns {string|undefined} Method name.
 */
export function getDefaultInputMethod(post) {
  const toy = post.toy ?? { defaultInputMethod: 'text' };
  return toy.defaultInputMethod;
}

/**
 * Retrieve the configured default output method for a post.
 * @param {Pick<Post, 'toy'>} post - The blog post.
 * @returns {string | undefined} Presenter key.
 */
export function getDefaultOutputMethod(post) {
  const toy = post.toy ?? {};
  return toy.defaultOutputMethod;
}

/**
 * Generate the toy UI components for a blog post.
 * @param {Post} post - The blog post.
 * @returns {string} HTML for the toy UI components.
 */
export function generateToyUISection(post) {
  const defaultMethods = {
    input: getDefaultInputMethod(post),
    output: getDefaultOutputMethod(post),
  };
  const sections = TOY_UI_SECTIONS_CONFIG.map(section => {
    const valueHTML = section.content(defaultMethods);
    return createLabeledSection({ label: section.label, valueHTML });
  });
  return join(sections);
}

/**
 * Generate the script element to load a toy component.
 * @param {Post} post - The blog post.
 * @returns {string} HTML script tag or empty string.
 */
export function generateToyScriptSection(post) {
  if (!hasToy(post)) {
    return '';
  }
  return generateToyScript(post);
}

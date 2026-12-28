import { headElement } from './head.js';
import { headerBanner } from './title.js';
import { createNavbar, createLinksBar } from './navbar.js';
import { createTag, createAttrPair, join, attrName } from './html.js';

/** @typedef {{label: string, valueHTML: string, wrapValueDiv?: boolean, keyExtraClasses?: string}} LabeledSection */

export const CLASS = {
  KEY: 'key',
  VALUE: 'value',
  ENTRY: 'entry',
  ARTICLE_TITLE: 'article-title',
  METADATA: 'metadata',
  FOOTER: 'footer',
  WARNING: 'warning',
  MEDIA: 'media',
};

const DIV_TAG_NAME = 'div';
const DATE_LOCALE = 'en-GB';
/** @type {Intl.DateTimeFormatOptions} */
const DATE_FORMAT_OPTIONS = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
};
const CONTAINER_ID = 'container';

/**
 * Create a div element with specified classes and content
 * @param {string} classes - CSS classes to apply to the div
 * @param {string} content - HTML content to place inside the div
 * @returns {string} - HTML div element
 */
export function createDiv(classes, content) {
  const classAttr = createAttrPair(attrName().CLASS, classes);
  return createTag(DIV_TAG_NAME, classAttr, content);
}

/**
 * Return the CSS class for a key element.
 * @param {string} [keyExtraClasses] - Optional extra CSS classes.
 * @returns {string} Computed class string.
 */
function getKeyClass(keyExtraClasses) {
  if (keyExtraClasses) {
    return `${CLASS.KEY} ${keyExtraClasses}`;
  }
  return CLASS.KEY;
}

/**
 * Combine a key div and value HTML into a labeled section pair.
 * @param {string} keyDiv - HTML for the key element.
 * @param {string} valueHTML - HTML for the value element.
 * @param {boolean|undefined} wrapValueDiv - Whether to wrap the value in a div.
 * @returns {string} Combined HTML pair.
 */
function buildLabeledSectionPair(keyDiv, valueHTML, wrapValueDiv) {
  const valuePart = labeledSectionValuePart(valueHTML, wrapValueDiv);
  return createPair(keyDiv, valuePart);
}

/**
 * Ensure that `wrapValueDiv` is defined on the args object.
 * @param {LabeledSection} args - Options for creating a labeled section.
 * @returns {LabeledSection} Args object with wrapValueDiv defaulted to true if undefined.
 */
function defaultWrapValueDiv(args) {
  if (Object.is(args.wrapValueDiv, undefined)) {
    args.wrapValueDiv = true;
  }
  return args;
}

/**
 * Ensure that `keyExtraClasses` exists on the args object.
 * @template {{keyExtraClasses?: string}} T
 * @param {T} args - Options for creating a labeled section.
 * @returns {T} Args object with keyExtraClasses defaulted to empty string.
 */
export function defaultKeyExtraClasses(args) {
  if (Object.is(args.keyExtraClasses, undefined)) {
    args.keyExtraClasses = '';
  }
  return args;
}

/**
 * Apply default values for labeled section options.
 * @param {LabeledSection} args - Options for creating a labeled section.
 * @returns {LabeledSection} Args object with defaults applied.
 */
function applyLabeledSectionDefaults(args) {
  return defaultKeyExtraClasses(defaultWrapValueDiv(args));
}

/**
 * Convert labeled section options into explicit arguments.
 * @param {LabeledSection} args - Options object for labeled section creation.
 * @returns {{keyDiv: string, valueHTML: string, wrapValueDiv: boolean|undefined}}
 *   Prepared arguments for section creation.
 */
function prepareLabeledSectionArgs(args) {
  const { label, valueHTML, wrapValueDiv, keyExtraClasses } =
    applyLabeledSectionDefaults(args);
  const keyClass = getKeyClass(keyExtraClasses);
  const keyDiv = createDiv(keyClass, label);
  return { keyDiv, valueHTML, wrapValueDiv };
}

/**
 * Build a labeled section from the provided options.
 * @param {object} args - Section creation options.
 * @param {string} args.label - Text label for the key.
 * @param {string} args.valueHTML - HTML for the value element.
 * @param {boolean} [args.wrapValueDiv] - Whether to wrap the value in a div.
 * @param {string} [args.keyExtraClasses] - Extra classes for the key div.
 * @returns {string} Labeled section HTML.
 */
export function createLabeledSection(args) {
  const { keyDiv, valueHTML, wrapValueDiv } = prepareLabeledSectionArgs(args);
  return buildLabeledSectionPair(keyDiv, valueHTML, wrapValueDiv);
}

/**
 * Optionally wrap value HTML in a value div.
 * @param {string} valueHTML - Value HTML to wrap.
 * @param {boolean|undefined} wrapValueDiv - Whether to wrap in a div.
 * @returns {string} Wrapped or raw value HTML.
 */
function labeledSectionValuePart(valueHTML, wrapValueDiv) {
  if (wrapValueDiv) {
    return createValueDiv(valueHTML);
  }
  return valueHTML;
}

/**
 * Join CSS classes into a space-separated string
 * @param {string[]} classes - Array of CSS class names
 * @returns {string} - Space-separated class string
 */
export function joinClasses(classes) {
  return classes.join(' ');
}

/**
 * Create a div with the value class and optional additional classes
 * @param {string} content - Content for the value div
 * @param {string[]} additionalClasses - Additional CSS classes to apply
 * @returns {string} - HTML div element with value class and any additional classes
 */
function createValueDiv(content, additionalClasses = []) {
  const classes = [CLASS.VALUE, ...additionalClasses];
  const joinedClasses = joinClasses(classes);
  return createDiv(joinedClasses, content);
}

/**
 * Create a pair with two elements
 * @param {string} first - The first element
 * @param {string} second - The second element
 * @returns {string} - Combined HTML without newlines
 */
export function createPair(first, second) {
  return join([first, second]);
}

/**
 * Convert a date string to a Date object
 * @param {string} dateString - The date string to convert
 * @returns {Date} - The Date object
 */
function createDateFromString(dateString) {
  return new Date(dateString);
}

/**
 * Format a date using the locale and options
 * @param {Date} date - The date to format
 * @returns {string} - The formatted date string
 */
function formatDateWithOptions(date) {
  return date.toLocaleDateString(DATE_LOCALE, DATE_FORMAT_OPTIONS);
}

/**
 * Format date in "4 May 2022" format
 * @param {string} dateString - The date string to format
 * @returns {string} - The formatted date string
 */
export function formatDate(dateString) {
  const date = createDateFromString(dateString);
  return formatDateWithOptions(date);
}

// Header components
// No longer using newlines and indentation
const BIO_TEXT = `Software developer and philosopher in Berlin`;

/**
 * Build the HTML for the page header section.
 * @returns {string} HTML representing the header section.
 */
function createHeaderContent() {
  const bio = createLabeledSection({
    label: '',
    valueHTML: `<p class="${CLASS.VALUE} ${CLASS.METADATA}">${BIO_TEXT}</p>`,
    wrapValueDiv: true,
  });
  return bio;
}

/**
 * Create a section with the given content
 * @param {string} content - The content to wrap in a section
 * @returns {string} - HTML for the section
 */
function createSection(content) {
  return createDiv(CLASS.ENTRY, content);
}

/**
 * Create the header section with banner and metadata
 * @returns {string} - HTML for the header section
 */
function createHeaderSection() {
  const headerContent = createHeaderContent();
  return createSection(headerContent);
}

// Footer components
const WARNING_MESSAGE =
  'All content is authored by Matt Heard and is <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>, unless otherwise noted.';

/**
 * Create the content for the footer section
 * @returns {string} - HTML for the footer content
 */
function createFooterContent() {
  const classes = joinClasses([CLASS.FOOTER, CLASS.VALUE, CLASS.WARNING]);
  const footerDiv = createDiv(classes, WARNING_MESSAGE);
  return createLabeledSection({
    label: '',
    valueHTML: footerDiv,
    wrapValueDiv: false,
  });
}

/**
 * Create the footer section with warning message
 * @returns {string} - HTML for the footer section
 */
function createFooterSection() {
  const footerContent = createFooterContent();
  return createSection(footerContent);
}

// Page structure
/**
 * Create the opening tag for the container div.
 * @returns {string} Opening div tag with container ID.
 */
function createContainerDivOpen() {
  const idAttr = createAttrPair(attrName().ID, CONTAINER_ID);
  return `<${DIV_TAG_NAME} ${idAttr}>`;
}

/**
 * Compose the array of HTML fragments for the page header.
 * @param {string} headerElement - The already generated header section.
 * @returns {string[]} Array of HTML fragments.
 */
function createHeaderContentArray(headerElement) {
  return [
    headElement(),
    '<body>',
    createContainerDivOpen(),
    '<!-- Header -->',
    headerBanner(),
    headerElement,
    '<!-- Navigation -->',
    createLinksBar(),
    createNavbar(),
  ];
}

/**
 * Generate the HTML for the beginning of the page including the header.
 * @returns {string} Combined HTML for the head, opening body tag and header.
 */
export function createPageHeader() {
  const headerElement = createHeaderSection();
  const contentArray = createHeaderContentArray(headerElement);
  return contentArray.join('');
}

/**
 * Create the closing container div.
 * @returns {string} Closing div tag.
 */
function createContainerDivClose() {
  return '</div>';
}

/**
 * Return the closing body tag.
 * @returns {string} </body> tag
 */
function createBodyClose() {
  return '</body>';
}

/**
 * Compose HTML fragments for the page footer section.
 * @param {string} footerElement - The generated footer section.
 * @returns {string[]} Array of HTML fragments for the footer.
 */
function createFooterContentArray(footerElement) {
  return [
    '',
    footerElement,
    createContainerDivClose(),
    '<script type="module" src="browser/main.js" defer></script>',
    '<script type="module" src="browser/webmcp.js" defer></script>',
    createBodyClose(),
  ];
}

/**
 * Create the HTML that closes the page with footer and scripts.
 * @returns {string} HTML string for the page footer.
 */
export function createPageFooter() {
  const footerElement = createFooterSection();
  const contentArray = createFooterContentArray(footerElement);
  return contentArray.join('');
}

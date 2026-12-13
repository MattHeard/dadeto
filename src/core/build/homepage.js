import { escapeHtml } from './html.js';

/** @typedef {{intro:string, links:string, filters:string, posts:string}} Sections */
/** @typedef {(sections: Sections) => string} Layout */

/**
 * Compose the homepage between the sticky banner and footer.
 * See docs/homepage-layout.md for custom panels and nested grids.
 * @type {Layout}
 */
export const homepageLayout = ({ intro, links, filters, posts }) =>
  intro + links + filters + posts;

/**
 * Require a whole number of character cells before emitting a CSS value.
 * @param {number} count Requested dimension.
 * @returns {number} Valid cell count.
 */
function cells(count) {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError('Use a positive whole number of character cells');
  }
  return count;
}

/**
 * Group trusted build-time HTML under a plain-text heading.
 * @param {string} title Panel heading.
 * @param {string} html Trusted content, including other grids or panels.
 * @param {number} rows Minimum height in lines including the heading.
 * @returns {string} Panel markup.
 */
export function panel(title, html, rows = 1) {
  return `<section class="home-panel" style="--panel-rows:${cells(rows)}"><h2>${escapeHtml(title)}</h2><div class="home-content">${html}</div></section>`;
}

/**
 * Lay out columns in reading order, wrapping when space runs out.
 * @param {...[number,string]} columns Pairs of character width and trusted HTML.
 * @returns {string} Responsive grid markup.
 */
export function grid(...columns) {
  const items = columns.map(
    ([width, html]) =>
      `<div class="home-column" style="--column-cells:${cells(width)}">${html}</div>`
  );
  return `<div class="home-grid">${items.join('')}</div>`;
}

/**
 * Opt-in composition for npm run generate -- --panels.
 * Keep the post stream full width so interactive toys have room to expand.
 * @type {Layout}
 */
export const panelLayout = ({ intro, links, filters, posts }) =>
  grid([39, panel('About', intro, 4)], [40, panel('Elsewhere', links, 4)]) +
  filters +
  posts;

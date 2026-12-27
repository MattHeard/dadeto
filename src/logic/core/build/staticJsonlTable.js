import { compareTableValues as compareValues } from '../../../core/tableCore.js';

/** @typedef {{index:number, values:Record<string,string|number>}} StaticTableRow */
/** @typedef {{source:string, columns:string[], collapsed?:boolean}} Definition */
/** @typedef {{columns:string[], collapsed:boolean, rows:StaticTableRow[]}} Table */
/**
 * Compare rows using all declared columns and stable source order.
 * @param {{index: number, values: Record<string, string|number>}} left First row.
 * @param {{index: number, values: Record<string, string|number>}} right Second row.
 * @param {string[]} columns Ordered columns.
 * @param {Record<string, string|undefined>} types Column types.
 * @returns {number} Stable sort comparison.
 */
function compareRows(left, right, columns, types) {
  for (const column of columns) {
    const comparison = compareValues(
      left.values[column],
      right.values[column],
      types[column]
    );
    if (comparison !== 0) return comparison;
  }
  return left.index - right.index;
}

/**
 * Escape text for an HTML attribute.
 * @param {string} value Attribute value.
 * @returns {string} Escaped attribute.
 */
function escapeAttribute(value) {
  const entities = /** @type {Record<string, string>} */ ({
    '&': '&amp;',
    '"': '&quot;',
    '<': '&lt;',
    '>': '&gt;',
  });
  return value.replace(/[&"<>]/g, character => entities[character]);
}
/**
 * Escape text for an HTML text node.
 * @param {string|number} value Text value.
 * @returns {string} Escaped text.
 */
function escapeText(value) {
  return `${value}`
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export { compareValues, compareRows };

/**
 * Sort the freshly parsed rows using the declared column order.
 * @param {Definition} entry Validated table descriptor.
 * @param {{rows:StaticTableRow[],types:Record<string,string|undefined>}} data Parsed rows and column types.
 * @returns {Table} Ordered table.
 */
export function orderTable(entry, { rows, types }) {
  rows.sort((left, right) => compareRows(left, right, entry.columns, types));
  return {
    columns: entry.columns,
    collapsed: entry.collapsed === true,
    rows,
  };
}

/**
 * Render validated table cells with separate text, attribute and script escaping.
 * @param {Table} table Ordered rows and display configuration.
 * @returns {string} Table markup.
 */
export function renderTable(table) {
  const payload = JSON.stringify(table).replace(/</g, '\\u003c');
  const open = table.collapsed ? '' : ' open';
  const headers = table.columns
    .map(
      column =>
        `<th scope="col"><button type="button" data-static-table-sort="${escapeAttribute(column)}" aria-label="Sort by ${escapeAttribute(column)}">${escapeText(column)} <span data-static-table-indicator="${escapeAttribute(column)}"></span></button></th>`
    )
    .join('');
  const body = table.rows
    .map(
      row =>
        `<tr>${table.columns.map(column => `<td>${escapeText(row.values[column])}</td>`).join('')}</tr>`
    )
    .join('');
  return `<details class="static-jsonl-table" data-static-jsonl-table${open}><summary>Table</summary><table><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table><script type="application/json" data-static-table-data>${payload}</script></details>`;
}

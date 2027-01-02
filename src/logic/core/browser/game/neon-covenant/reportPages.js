import { wrapDialogueText } from '../mosslight-valley/dialogueRows.js';
/**
 * Measure report prose once for forecasts and settlement pagination.
 * @param {string[]} report Complete explanatory paragraphs.
 * @returns {string[]} Consecutive bounded rows with no clipped words.
 */
export function labReportLines(report) {
  return report.flatMap(text => wrapDialogueText(text, 28));
}

/**
 * Paginate measured text shared by forecasts and settlement explanations.
 * @template Choice
 * @param {{text: string, choices?: Choice[]}[]} nodes Unbounded authored paragraphs.
 * @param {number} [rowLimit] Rows per page, reserving space for choice controls when needed.
 * @returns {{text: string, choices?: Choice[]}[]} Complete bounded dialogue nodes.
 */
export function readableLabPages(nodes, rowLimit = 6) {
  return nodes.flatMap(node => {
    const rows = labReportLines([node.text]);
    const pages = /** @type {{text: string, choices?: Choice[]}[]} */ ([]);
    for (let start = 0; start < rows.length; start += rowLimit)
      pages.push({ text: rows.slice(start, start + rowLimit).join(' ') });
    if (node.choices) pages[pages.length - 1].choices = node.choices;
    return pages;
  });
}

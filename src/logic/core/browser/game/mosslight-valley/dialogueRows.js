/**
 * Wrap pixel-font prose into conservative 140px-wide rows, including long words.
 * @param {string} text Authored dialogue text.
 * @param {number} [columns] Maximum characters per row.
 * @returns {string[]} Rows fitting the shared 8px monospace font.
 */
export function wrapDialogueText(text, columns = 28) {
  const words = text
    .split(/\s/)
    .flatMap(word => word.match(new RegExp(`.{1,${columns}}`, 'gu')) || []);
  const rows = [''];
  for (const word of words) {
    const index = rows.length - 1;
    const trial = [rows[index], word].filter(Boolean).join(' ');
    if (trial.length > columns) rows.push(word);
    else rows[index] = trial;
  }
  return rows;
}

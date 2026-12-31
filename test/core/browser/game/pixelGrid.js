import { expect } from '@jest/globals';

/**
 * Record the visible art and its palette in a compact 12 by 12 grid.
 * @param {Array<{x:number,y:number,width:number,height:number,fill:string}>} pixels Opaque pixels.
 * @returns {string} Indexed rows with the corresponding colours.
 */
export function pixelGrid(pixels) {
  const rows = Array.from({ length: 12 }, () => Array(12).fill('.'));
  const colours = [];
  for (const { x, y, width, height, fill } of pixels) {
    if (
      width !== 1 ||
      height !== 1 ||
      typeof fill !== 'string' ||
      rows[y]?.[x] !== '.'
    )
      throw new Error('Expected distinct opaque unit pixels within the tile');
    if (!colours.includes(fill)) colours.push(fill);
    rows[y][x] = colours.indexOf(fill);
  }
  expect(pixels.length).toBeGreaterThan(0);
  return [colours.join(' '), ...rows.map(row => row.join(''))].join('\n');
}

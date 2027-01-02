import { expect, test } from '@jest/globals';
import { wrapDialogueText } from '../../../../src/logic/core/browser/game/mosslight-valley/dialogueRows.js';
import {
  labReportLines,
  readableLabPages,
} from '../../../../src/logic/core/browser/game/neon-covenant/reportPages.js';

test('dialogue respects exact widths, whitespace, and long words', () => {
  expect(wrapDialogueText('')).toEqual(['']);
  expect(wrapDialogueText('  red\t  fox\njumps  ', 7)).toEqual([
    'red fox',
    'jumps',
  ]);
  expect(wrapDialogueText('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij']);
  const full = 'a'.repeat(28);
  expect(wrapDialogueText(full + 'bc')).toEqual([full, 'bc']);
  expect(labReportLines([full + 'bc', 'next'])).toEqual([full, 'bc', 'next']);
});

test('choices stay on the final page of their own paragraph', () => {
  const choices = [{ command: 'cooling' }];
  const rows = Array.from({ length: 7 }, (_, i) => String(i).repeat(28));
  const node = { text: rows.join(' '), choices };
  expect(readableLabPages([node, { text: 'last' }])).toStrictEqual([
    { text: rows.slice(0, 6).join(' ') },
    { text: rows[6], choices },
    { text: 'last' },
  ]);
  expect(readableLabPages([node], 3)).toStrictEqual([
    { text: rows.slice(0, 3).join(' ') },
    { text: rows.slice(3, 6).join(' ') },
    { text: rows[6], choices },
  ]);
  expect(
    readableLabPages([{ text: rows.slice(0, 6).join(' ') }], 3)
  ).toStrictEqual([
    { text: rows.slice(0, 3).join(' ') },
    { text: rows.slice(3, 6).join(' ') },
  ]);
});

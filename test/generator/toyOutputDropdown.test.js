import { describe, test, expect } from '@jest/globals';
import { generateBlog } from '../../src/build/generator.js';

const header = '<body>';
const footer = '</body>';
const wrapHtml = content => `<html>${content}</html>`;

const blog = {
  posts: [
    {
      key: 'TOY',
      title: 'Toy Post',
      publicationDate: '2024-01-01',
      toy: {
        modulePath: './toys/2024-01-01/example.js',
        functionName: 'example',
      },
    },
  ],
};

const OPTIONS = [
  '<option value="text">Text</option>',
  '<option value="pre">Preformatted text</option>',
  '<option value="copy-to-clipboard">Copy to clipboard</option>',
  '<option value="canvas-2d">Canvas</option>',
  '<option value="paint">Paint</option>',
  '<option value="graph-2d">Graph</option>',
  '<option value="ledger-ingest">Ledger report</option>',
  '<option value="real-hourly-wage">Real hourly wage</option>',
  '<option value="joycon-mapping">Joy-Con mapping</option>',
  '<option value="realtime-voice">Realtime voice</option>',
  '<option value="tic-tac-toe">Tic-tac-toe</option>',
  '<option value="battleship-solitaire-fleet">Solitaire fleet</option>',
  '<option value="battleship-solitaire-clues-presenter">Solitaire clues</option>',
];

describe('toy output dropdown', () => {
  test('includes all output type options', () => {
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    OPTIONS.forEach(option => {
      expect(html).toContain(option);
    });
  });

  test('contains expected number of options', () => {
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    const match = html.match(
      /<select class="output" aria-label="Toy output">([\s\S]*?)<\/select>/
    );
    expect(match).not.toBeNull();
    const optionCount = (match[1].match(/<option/g) || []).length;
    expect(optionCount).toBe(OPTIONS.length);
  });

  test('options appear in fixed order', () => {
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    const match = html.match(
      /<select class="output" aria-label="Toy output">([\s\S]*?)<\/select>/
    );
    expect(match).not.toBeNull();
    const options = match[1].replace(/\n/g, '').trim();
    expect(options).toBe(OPTIONS.join(''));
  });

  test('renders dropdown with expected markup', () => {
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    const expected = `<select class="output" aria-label="Toy output">${OPTIONS.join('')}</select>`;
    expect(html).toContain(expected);
  });

  test('parsed dropdown options match expected pairs', () => {
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    const match = html.match(
      /<select class="output" aria-label="Toy output">([\s\S]*?)<\/select>/
    );
    expect(match).not.toBeNull();
    const optionRegex = /<option value="([^"]+)">([^<]*)<\/option>/g;
    const pairs = [];
    let m;
    while ((m = optionRegex.exec(match[1])) !== null) {
      pairs.push([m[1], m[2]]);
    }
    const expectedPairs = [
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
    expect(pairs).toEqual(expectedPairs);
  });
});

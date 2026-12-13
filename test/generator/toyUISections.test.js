import { describe, test, expect } from '@jest/globals';
import { generateBlog } from '../../src/build/generator.js';

const header = '<body>';
const footer = '</body>';
const wrapHtml = c => `<html>${c}</html>`;

describe('TOY_UI_SECTIONS integration', () => {
  test('generateBlog includes input dropdown and submit button', () => {
    const blog = {
      posts: [
        {
          key: 'TOYUI',
          title: 'Toy Post',
          publicationDate: '2024-01-01',
          content: ['text'],
          toy: {
            modulePath: './toys/2024-01-01/example.js',
            functionName: 'example',
          },
        },
      ],
    };
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    expect(html).toContain('<select class="input" aria-label="Toy input">');
    expect(html).toContain('class="toy-swap-toggle" aria-pressed="false"');
    expect(html).toContain('<button type="button" class="toy-focus-toggle">');
    expect(html).toContain('<button type="submit" disabled>Submit</button>');
  });

  test('generateBlog selects configured default input method', () => {
    const blog = {
      posts: [
        {
          key: 'SELDEF',
          title: 'Select Default',
          publicationDate: '2024-01-02',
          content: ['x'],
          toy: {
            modulePath: './toys/2024-01-02/example.js',
            functionName: 'example',
            defaultInputMethod: 'number',
          },
        },
      ],
    };
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    expect(html).toContain('<option value="number" selected>Number</option>');
  });

  test('generateBlog offers and selects the Mosslight virtual keypad', () => {
    const blog = {
      posts: [
        {
          key: 'MOSS1',
          title: 'Mosslight Valley',
          publicationDate: '2026-09-30',
          content: ['x'],
          toy: {
            modulePath: './game/mosslightValley.js',
            functionName: 'mosslightValley',
            defaultInputMethod: 'mosslight-keypad',
          },
        },
      ],
    };
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    expect(html).toContain(
      '<option value="mosslight-keypad" selected>Mosslight keypad</option>'
    );
  });

  test('generateBlog selects configured default output method', () => {
    const blog = {
      posts: [
        {
          key: 'OUTDEF',
          title: 'Output Default',
          publicationDate: '2024-01-02',
          content: ['x'],
          toy: {
            modulePath: './toys/2024-01-02/example.js',
            functionName: 'example',
            defaultOutputMethod: 'ledger-ingest',
          },
        },
      ],
    };
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    expect(html).toContain('<option value="ledger-ingest" selected>');
  });

  test('generateBlog selects the canvas output method', () => {
    const blog = {
      posts: [
        {
          key: 'CANVAS',
          title: 'Canvas',
          publicationDate: '2026-06-12',
          content: ['x'],
          toy: {
            modulePath: './toys/2026-06-12/canvasDoodle.js',
            functionName: 'canvasDoodle',
            defaultOutputMethod: 'canvas-2d',
          },
        },
      ],
    };
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    expect(html).toContain('<option value="canvas-2d" selected>');
  });

  test('generateBlog selects the graph output method', () => {
    const blog = {
      posts: [
        {
          key: 'GRAPH',
          title: 'Graph',
          publicationDate: '2026-06-13',
          content: ['x'],
          toy: {
            modulePath: './toys/2026-06-13/graphPlot.js',
            functionName: 'graphPlot',
            defaultOutputMethod: 'graph-2d',
          },
        },
      ],
    };
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    expect(html).toContain('<option value="graph-2d" selected>');
  });

  test('generateBlog defaults to text input method', () => {
    const blog = {
      posts: [
        {
          key: 'NODEFAULT',
          title: 'No Default',
          publicationDate: '2024-01-03',
          content: ['x'],
          toy: {
            modulePath: './toys/2024-01-03/example.js',
            functionName: 'example',
          },
        },
      ],
    };
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    expect(html).toContain('<select class="input" aria-label="Toy input">');
    expect(html).toContain('<option value="text">Text</option>');
    expect(html).not.toContain('selected');
  });

  test('generateBlog input dropdown includes all input method options', () => {
    const blog = {
      posts: [
        {
          key: 'ALLINPUTS',
          title: 'All Inputs',
          publicationDate: '2025-01-01',
          content: ['text'],
          toy: {
            modulePath: './toys/2024-01-01/example.js',
            functionName: 'example',
          },
        },
      ],
    };
    const html = generateBlog({ blog, header, footer }, wrapHtml);
    const match = html.match(
      /<select class="input" aria-label="Toy input">([\s\S]*?)<\/select>/
    );
    expect(match).not.toBeNull();
    const dropdown = match[1];
    const expectedOptions = [
      'text',
      'textarea',
      'life-seed',
      'file',
      'number',
      'kv',
      'keyboard-capture',
      'mobile-controls',
      'gamepad-capture',
      'gamepad-button-mapper',
      'dendrite-story',
      'dendrite-page',
    ];
    for (const value of expectedOptions) {
      expect(dropdown).toContain(`<option value="${value}">`);
    }
  });
});

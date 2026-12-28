import { expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { hello } from '../../../src/logic/core/browser/toys/2024-10-02/hello.js';
import { identity } from '../../../src/logic/core/browser/toys/2025-03-19/identity.js';
import { paint } from '../../../src/logic/core/browser/toys/2026-11-14/paint.js';

const { posts } = JSON.parse(
  readFileSync(new URL('../../../src/build/blog.json', import.meta.url), 'utf8')
);

test.each([
  ['2024-10-02', hello, 'Hello world'],
  ['2025-03-19', identity, 'input'],
  ['2026-11-14', paint, '{}'],
])(
  'publishes the typed toy for %s with its original output',
  (date, toy, output) => {
    const modulePath = `/logic/core/browser/toys/${date}/${toy.name}.js`;
    const matches = posts.filter(post => post.toy?.modulePath === modulePath);
    expect(matches).toHaveLength(1);
    expect(matches[0].toy.functionName).toBe(toy.name);
    expect(toy('input')).toBe(output);
  }
);

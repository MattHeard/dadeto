import { readFileSync } from 'node:fs';
import { generateBlogKey } from '../../src/core/browser/toys/2026-02-21/generateBlogKey.js';

const { posts } = JSON.parse(readFileSync('src/build/blog.json', 'utf8'));

test('the entire catalogue fits the five-character key column', () => {
  const keys = posts.map(post => post.key);
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys.filter(key => key.length > 5)).toEqual([]);
});

test('recent entries use generated keys with earlier collisions reserved', () => {
  const existingKeys = posts
    .filter(post => !(post.publicationDate >= '2026-09-01'))
    .map(post => post.key);
  const recent = posts
    .filter(post => post.publicationDate >= '2026-09-01')
    .sort(
      (a, b) =>
        a.publicationDate.localeCompare(b.publicationDate) ||
        a.key.localeCompare(b.key)
    );
  for (const { title, key } of recent) {
    const input = JSON.stringify({ title, existingKeys });
    expect(JSON.parse(generateBlogKey(input))).toBe(key);
    existingKeys.push(key);
  }
});

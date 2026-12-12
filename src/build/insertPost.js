#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { generateBlogKey } from '../core/browser/toys/2026-02-21/generateBlogKey.js';

const path = new URL('./blog.json', import.meta.url);
const string = { type: 'string' };
const { values } = parseArgs({
  options: { key: string, title: string, content: string, tags: string },
});
const { title, content, tags } = values;

async function main() {
  if (!title) throw new Error('--title is required');
  if (!content) throw new Error('--content is required');
  const blog = JSON.parse(await readFile(path, 'utf8'));
  const existingKeys = blog.posts.map(post => post.key);
  const input = JSON.stringify({ title, existingKeys });
  const key = JSON.parse(generateBlogKey(input));
  if (!key || key.length > 5) {
    throw new Error('Cannot generate a five-character key for this title.');
  }
  if (values.key && values.key !== key) {
    throw new Error('Use the generated key: ' + key);
  }
  const now = new Date();
  const publicationDate = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  const post = { key, title, publicationDate, content: [content] };
  if (tags) post.tags = tags.split(',').map(tag => tag.trim());
  blog.posts.unshift(post);
  await writeFile(path, JSON.stringify(blog, null, 2) + '\n', 'utf8');
  console.log('Post inserted successfully!');
  console.log(`Key: ${key}`);
  console.log(`Title: ${title}`);
  console.log(`Date: ${publicationDate}`);
  console.log('');
  console.log("Run 'npm run generate' to rebuild the blog.");
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});

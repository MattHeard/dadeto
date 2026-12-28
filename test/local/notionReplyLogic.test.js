import { expect, it } from '@jest/globals';
import { parseNotionToken } from '../../src/logic/boundary/local/notion-codex/token.js';
import { parseNotionResponse } from '../../src/logic/boundary/local/notion-codex/response.js';
import { buildReplyPayload } from '../../src/logic/core/local/notion-codex/reply.js';

it('skips invalid tokens and trims the first usable one', () => {
  expect(
    parseNotionToken({ A: 4, B: ' ', C: ' key ', D: 'later' }, [
      'A',
      'B',
      'C',
      'D',
    ])
  ).toStrictEqual({ ok: true, value: { envName: 'C', token: 'key' } });
  expect(parseNotionToken({}, ['A', 'B'])).toStrictEqual({
    ok: false,
    error: 'Missing Notion API token. Set one of: A, B.',
  });
});

it.each([
  ['', null],
  ['plain', 'plain'],
  ['{"ok":1}', { ok: 1 }],
  ['false', false],
])('decodes successful response %j', (text, value) => {
  expect(parseNotionResponse(true, 200, text)).toStrictEqual({
    ok: true,
    value,
  });
});

it.each([
  ['', 'null'],
  ['plain', 'plain'],
  ['{"code":"invalid","message":"bad"}', 'invalid - bad'],
  ['{"code":4,"message":"bad"}', 'bad'],
  ['{"code":"","message":"only"}', 'only'],
  ['{"code":"invalid","message":false}', 'invalid'],
  ['{}', ''],
])('reports failure details for %j', (text, details) => {
  expect(parseNotionResponse(false, 403, text)).toStrictEqual({
    ok: false,
    error: `Notion API request failed with HTTP 403: ${details}`,
  });
});

const pageIdKey = 'page_id';
const richTextKey = 'rich_text';
it('preserves the reply across exact chunk boundaries and partial chunks', () => {
  for (const sizes of [
    [20],
    [1800],
    [1800, 1],
    [1800, 1800],
    [1800, 1800, 1],
  ]) {
    const prefix = 'Codex reply run\n\n';
    const length = sizes.reduce((total, size) => total + size, 0);
    const message = `${'x'.repeat(length - prefix.length - 1)}!`;
    const payload = buildReplyPayload({
      pageId: 'page',
      runId: 'run',
      message: `${message}  `,
    });
    const chunks = payload[richTextKey];
    expect(chunks.length).toBe(sizes.length);
    expect(payload.parent).toStrictEqual({ [pageIdKey]: 'page' });
    expect(chunks.map(chunk => chunk.text.content.length)).toEqual(sizes);
    expect(chunks.every(chunk => chunk.type === 'text')).toBe(true);
    expect(chunks.map(chunk => chunk.text.content).join('')).toBe(
      prefix + message
    );
  }
});

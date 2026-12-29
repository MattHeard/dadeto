import { readFileSync } from 'node:fs';
import { buildNotionCodexPrompt } from '../../../../src/logic/core/local/notion-prompt.js';
import { promptTokenNames } from '../../../../src/logic/boundary/local/notion-prompt.js';

describe('notion codex prompt core', () => {
  test('uses default token env names when none configured', () => {
    const text = buildNotionCodexPrompt({
      tokenNames: promptTokenNames(undefined),
      config: {
        notion: {
          dadetoPageId: 'a',
          dadetoPageUrl: 'u1',
          symphonyPageId: 'b',
          symphonyPageUrl: 'u2',
          taskDataSourceUrl: 'u3',
          taskContext: '',
          taskStatus: '',
          messageSearchQuery: '',
          inboxPageIds: [],
        },
      },
      repoRoot: '/repo',
      runId: 'run:id',
      nowIso: '2026-01-01T00:00:00.000Z',
    });

    const original = readFileSync(
      new URL(
        '../../../fixtures/typed-logic/notion-prompt.txt',
        import.meta.url
      ),
      'utf8'
    );
    expect(`${text}\n`).toBe(original);
  });

  test('lists configured inbox pages and token environment names', () => {
    const text = buildNotionCodexPrompt({
      tokenNames: promptTokenNames(['TOKEN_A', 'TOKEN_B']),
      config: {
        notion: {
          dadetoPageId: 'a',
          dadetoPageUrl: 'u1',
          symphonyPageId: 'b',
          symphonyPageUrl: 'u2',
          taskDataSourceUrl: 'u3',
          taskContext: '',
          taskStatus: '',
          messageSearchQuery: '',
          inboxPageIds: ['inbox-a', 'inbox-b'],
        },
      },
      repoRoot: '/repo',
      runId: 'run:id',
      nowIso: '2026-01-01T00:00:00.000Z',
    });

    expect(text).toContain('- inbox-a\n- inbox-b');
    expect(text).toContain('TOKEN_A or TOKEN_B');
  });
});

test.each([[], 'invalid', null].map(value => [value]))(
  'uses standard token sources for %j',
  names => {
    expect(promptTokenNames(names)).toEqual(['NOTION_API_KEY', 'NOTION_TOKEN']);
  }
);

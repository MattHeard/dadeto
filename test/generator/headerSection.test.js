import { describe, test, expect } from '@jest/globals';

describe('header section generation', () => {
  test('generateBlogOuter includes banner and metadata when importing normally', async () => {
    const { generateBlogOuter } = await import('../../src/build/generator.js');
    const html = generateBlogOuter({ posts: [] });
    expect(html).toContain('aria-label="Matt Heard"');
    expect(html).toContain('Software developer and philosopher in Berlin');
  });

  test('header keeps the banner key empty before navigation', async () => {
    const { getBlogGenerationArgs } = await import(
      '../../src/build/generator.js'
    );
    const { header } = getBlogGenerationArgs();
    const keyMatches = [...header.matchAll(/<div class="key">([^<]*)<\/div>/g)];
    expect(keyMatches.map(([, text]) => text)).toEqual([
      '',
      'links',
      'view',
      'acc',
    ]);
  });

  test('header joins parts without unexpected separators', async () => {
    const { getBlogGenerationArgs } = await import(
      '../../src/build/generator.js'
    );
    const { header } = getBlogGenerationArgs();
    expect(header.includes('Stryker was here!')).toBe(false);
  });
});

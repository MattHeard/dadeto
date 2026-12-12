import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export function checkHomepageGrid(html: string) {
  test.beforeEach(async ({ page }) => {
    await page.route('**/*', route => {
      const { pathname } = new URL(route.request().url());
      if (
        route.request().url() === 'https://grid.test/' &&
        route.request().isNavigationRequest()
      ) {
        return route.fulfill({ contentType: 'text/html', body: html });
      }
      if (
        /^\/fonts\/sarasa-gothic\/v1\.0\.40\/sarasa-fixed-sc-(regular|bold)\.woff2$/.test(
          pathname
        )
      ) {
        return route.fulfill({
          contentType: 'font/woff2',
          path: fileURLToPath(
            new URL('../../src/browser/assets' + pathname, import.meta.url)
          ),
        });
      }
      return route.abort();
    });
    await page.goto('https://grid.test/');
  });
  test('divides spare cells in the golden ratio and keeps selection in the text column', async ({
    page,
  }) => {
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [
      [1366, 768],
      [787, 720],
      [393, 852],
      [321, 641],
    ]) {
      await page.setViewportSize({ width, height });
      const result = await page.evaluate(() => {
        const grid = document.querySelector('#container')!;
        const rect = grid.getBoundingClientRect();
        const text = grid.querySelector('.nav-entry > .value')!;
        const original = 'Wi中'.repeat(60);
        text.textContent = original;
        const range = document.createRange();
        range.setStart(text.firstChild!, 0);
        range.setEnd(text.firstChild!, 3);
        const advance = range.getBoundingClientRect().width;
        range.selectNodeContents(text);
        const selection = window.getSelection()!;
        selection.removeAllRanges();
        selection.addRange(range);
        return {
          advance,
          selected: selection.toString() === original,
          wrapped: range.getBoundingClientRect().height > 24,
          width: rect.width,
          left: rect.left,
          top: grid.firstElementChild!.getBoundingClientRect().top + scrollY,
          available: document.documentElement.clientWidth,
          overflow:
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        };
      });
      expect(result.advance).toBeCloseTo(32, 1);
      expect(result.selected && result.wrapped).toBe(true);
      expect(result.overflow).toBe(false);
      expect(result.width).toBe(
        Math.min(640, Math.floor(result.available / 8) * 8)
      );
      const spare = Math.floor((result.available - result.width) / 8);
      const left = Math.round(spare / (1 + (1 + Math.sqrt(5)) / 2));
      expect(result.left).toBeCloseTo((result.available % 8) / 2 + left * 8, 1);
      expect(result.top).toBeCloseTo((height % 24) / 2, 1);
    }
  });

  test('centers an odd-sized image in the smallest whole cells', async ({
    page,
  }) => {
    const image = page
      .locator('.entry:not(.release-beta) > .value > img')
      .first();
    await image.evaluate((img: HTMLImageElement) => {
      img.loading = 'eager';
      img.src =
        'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="301" height="173"/>';
      return img.decode();
    });
    await expect
      .poll(() =>
        image.evaluate((img: HTMLImageElement) => {
          const inner = img.getBoundingClientRect();
          const outer = img.parentElement!.getBoundingClientRect();
          return [
            outer.width,
            outer.height,
            inner.x - outer.x,
            inner.y - outer.y,
          ];
        })
      )
      .toEqual([304, 192, 1.5, 9.5]);
  });
}

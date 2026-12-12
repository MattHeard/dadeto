import { expect, test } from '@playwright/test';
import { checkHomepageGrid } from '../duospace.helpers';
import { readFileSync } from 'node:fs';

checkHomepageGrid(readFileSync('public/index.html', 'utf8'));

test('collapses to one sticky row, respects reduced motion and expands at the top', async ({
  page,
}) => {
  const header = page.locator('.masthead a');
  await page.setViewportSize({ width: 800, height: 640 });
  await expect(header).toHaveCSS('height', '72px');
  await expect(page.locator('.wide-name')).toBeVisible();
  expect(
    await page
      .locator('.wide-name')
      .evaluate(el => el.textContent!.split('\n').length)
  ).toBe(3);
  await page.evaluate(() => window.scrollTo(0, 1));
  await expect(header).toHaveCSS('height', '24px');
  await page.evaluate(() => window.scrollTo(0, 540));
  await expect.poll(async () => (await header.boundingBox())?.y).toBe(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.wordmark')).toHaveCSS('animation-name', 'none');
  await expect(header).toHaveCSS('transition-duration', '0s');
  await header.click();
  await expect(header).toHaveCSS('height', '72px');
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(page.locator('.small-name')).toBeVisible();
  await expect(page.locator('.wide-name')).toBeHidden();
});

test('keeps old post links usable and highlights the paired label', async ({
  page,
}) => {
  await page.evaluate(() => {
    location.hash = 'TETRA1';
  });
  await expect(page).toHaveURL(/#TETR1$/);
  const date = page.locator('#TETR1 .key').filter({ hasText: 'pubAt' });
  await page.locator('#TETR1 .key + .value.metadata').first().hover();
  await expect(date).toHaveCSS('color', 'rgb(51, 204, 255)');
});

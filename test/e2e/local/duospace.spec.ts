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

test('all toy modes fit the field independently at narrow and wide sizes', async ({
  page,
}) => {
  // Load the built handlers without starting the rest of the site or its services.
  await page.route(
    /^https:\/\/grid\.test\/(core|browser|logic)\/[a-zA-Z0-9_./-]+\.js$/,
    route =>
      route.fulfill({
        path: 'public' + new URL(route.request().url()).pathname,
        contentType: 'text/javascript',
      })
  );
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 393, 1056]) {
    await page.setViewportSize({ width, height: 800 });
    const result = await page.evaluate(async () => {
      const toys = await import('/core/browser/toys.js');
      const { dom } = await import('/browser/document.js');
      const article = document.getElementById('PAIN1')!;
      const input = article.querySelector<HTMLSelectElement>('select.input')!;
      const output = article.querySelector<HTMLSelectElement>('select.output')!;
      const issues: string[] = [];
      const inspect = (select: HTMLSelectElement) => {
        const box = select.closest<HTMLElement>('.value')!;
        if (box.scrollWidth > box.clientWidth + 1) issues.push(select.value);
      };
      const change = toys.createInputDropdownHandler(dom);
      for (const option of input.options) {
        input.value = option.value;
        change({ currentTarget: input });
        inspect(input);
        if (input.value === 'life-seed') {
          const field = article.querySelector('.life-seed-form input')!;
          if (field.getBoundingClientRect().width < 120)
            issues.push('seed width');
        }
      }
      input.value = 'text';
      change({ currentTarget: input });
      const data = () => ({
        output: {
          PAIN1: JSON.stringify({
            canonicalTransactions: [],
            width: 10,
            height: 10,
            ships: [],
          }),
        },
      });
      for (const option of output.options) {
        output.value = option.value;
        toys.handleDropdownChange(output, data, dom);
        inspect(output);
      }
      return { inputs: input.length, outputs: output.length, issues };
    });
    expect(result).toEqual({ inputs: 18, outputs: 13, issues: [] });
  }
});

test.describe('touch controls', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 820 } });

  test('aligns keys with two-row controls and includes the manual brackets', async ({
    page,
  }) => {
    await page.evaluate(() => document.fonts.ready);
    for (const selector of [
      '.filter-button',
      '#PAIN1 .manual-link',
      '#PAIN1 select.input',
      '#PAIN1 select.output',
    ]) {
      const control = page.locator(selector).first();
      const offset = await control.evaluate(el => {
        const key = el.closest('.manual, .value')!.previousElementSibling!;
        const box = el.getBoundingClientRect();
        const line = parseFloat(getComputedStyle(key).lineHeight);
        return (
          key.getBoundingClientRect().top + line / 2 - box.top - box.height / 2
        );
      });
      expect(offset).toBeCloseTo(0);
    }
    const button = page.locator('#PAIN1 .manual-link');
    await button.evaluate(el => {
      el.addEventListener('click', () => el.setAttribute('data-tapped', 'yes'));
    });
    await button.tap({ position: { x: 3, y: 24 } });
    await expect(button).toHaveAttribute('data-tapped', 'yes');
  });
});

test('readers can arrange live posts and return to the original feed', async ({
  page,
}) => {
  await page.route('https://grid.test/core/browser/homeLayout.js', route =>
    route.fulfill({
      path: 'public/core/browser/homeLayout.js',
      contentType: 'text/javascript',
    })
  );
  await page.evaluate(async () => {
    const { initializeHomeLayout } = await import(
      '/core/browser/homeLayout.js'
    );
    initializeHomeLayout(document);
  });
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true }).first();
  await page.setViewportSize({ width: 1040, height: 800 });
  await button('Layout').click();
  await button('Split').click();
  const picker = page.locator('.layout-picker');
  await expect(
    picker.locator('option').filter({ hasText: 'BILL1 ·' })
  ).toHaveCount(0);
  await picker.selectOption({ label: 'PAIN1 · Paint' });
  await expect(page.locator('.layout-slot #PAIN1')).toBeVisible();
  const columns = page.locator('.layout-column');
  await expect(columns).toHaveCount(2);
  const x = () =>
    columns.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().x));
  const [left, right] = await x();
  expect(right).toBeGreaterThan(left);
  expect((right - left) % 8).toBe(0);
  await page.setViewportSize({ width: 393, height: 800 });
  const [a, b] = await x();
  expect(a).toBe(b);
  await page.locator('.layout-slot summary').first().click();
  await expect(page.locator('.layout-slot article').first()).toBeHidden();
  await button('Merge →').click();
  await expect(columns).toHaveCount(1);
  await button('+ Row').click();
  await expect(page.locator('.layout-row')).toHaveCount(2);
  await button('Reset layout').click();
  await expect(page.locator('.layout-board')).toHaveCount(0);
  await expect(page.locator('#container > #PAIN1')).toBeVisible();
  await expect(page.locator('#container > #BILL1')).toBeHidden();
});

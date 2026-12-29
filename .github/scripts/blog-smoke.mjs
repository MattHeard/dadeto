import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    baseURL: 'https://staging.mattheard.net',
  });
  await page.goto('/billing/?beta');
  await expect(page.locator('#status')).toContainText('Sign in with', {
    timeout: 15000,
  });
  await expect(page.locator('#signinButton iframe').first()).toBeVisible();
  await page.goto('/object-minute-rental-search/');
  const form = page.locator('#rental-search-form');
  const rawEndpoint = await form.getAttribute('data-search-endpoint');
  expect(rawEndpoint).toMatch(/^https:\/\//);
  const endpoint = new URL(rawEndpoint).href;
  for (const [prefix, days] of [
    ['delivery', 2],
    ['pickup', 3],
  ]) {
    await form.locator(`[name=${prefix}Latitude]`).fill('-41.2865');
    await form.locator(`[name=${prefix}Longitude]`).fill('174.7762');
    const date = new Date(Date.now() + days * 86400000);
    await form
      .locator(`[name=${prefix}Time]`)
      .fill(date.toISOString().slice(0, 16));
  }
  const [response] = await Promise.all([
    page.waitForResponse(
      r => r.url() === endpoint && r.request().method() === 'POST'
    ),
    form.getByRole('button').click(),
  ]);
  expect(response.ok()).toBeTruthy();
  await expect(form.getByRole('button')).toBeEnabled();
  await expect(page.locator('#search-status')).not.toHaveText(
    /Search error|Searching…|^$/
  );
} finally {
  await browser.close();
}

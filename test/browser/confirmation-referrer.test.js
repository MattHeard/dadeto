import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

it('shares only the secure origin with Google on payment confirmation', () => {
  const page = new URL(
    '../../src/content/pages/billing/success/index.html',
    import.meta.url
  );
  const { document } = new JSDOM(readFileSync(page, 'utf8')).window;
  const policy = document.querySelector('meta[name="referrer"]');
  expect(policy.content).toBe('strict-origin');
  expect(policy.closest('head')).toBe(document.head);
});

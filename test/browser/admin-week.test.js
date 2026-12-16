import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { runInNewContext } from 'node:vm';
import { jest } from '@jest/globals';

it('shows seven daily columns for all catalog intents and pools and clears on failure', async () => {
  const html = readFileSync('infra/admin.html', 'utf8');
  const { document } = new JSDOM(html).window;
  const script = Array.from(document.scripts).find(s =>
    s.textContent.includes('#weekLoad')
  );
  const user = { getIdToken: async () => 'test' };
  const days = Array.from({ length: 7 }, (_, i) => ({
    day: '2026-01-0' + (i + 1),
    balances: { positive: 12345 },
    settled: {},
    recorded: true,
    logs: { 'read-dendrite-help': 0 },
  }));
  const fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ days }) })
    .mockResolvedValueOnce({ ok: false });
  runInNewContext(script.textContent.replace(/^ *import .*;$/gm, ''), {
    document,
    fetch,
    getAuth: () => ({ currentUser: user }),
    loadStaticConfig: async () => ({ generateStatsUrl: 'stats' }),
  });
  const button = document.querySelector('#weekLoad');
  await button.onclick();
  const rows = document.querySelectorAll('#week tbody tr');
  expect(rows).toHaveLength(20);
  for (const row of rows) expect(row.cells).toHaveLength(8);
  const ids = Array.from(rows)
    .slice(3)
    .map(row => row.cells[0].textContent);
  const catalog = JSON.parse(
    readFileSync('docs/billing-intent-catalog.json', 'utf8')
  );
  expect(ids.sort()).toEqual(catalog.intents.map(item => item.intentId).sort());
  expect(rows[0].cells[1].textContent).toBe('—');
  expect(rows[2].cells[1].textContent).toBe('12,345');
  expect(rows[3].cells[1].textContent).toBe('0');
  await button.onclick();
  expect(document.querySelector('#weekTables').children).toHaveLength(0);
  expect(button.disabled).toBe(false);
});

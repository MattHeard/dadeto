/* @jest-environment jsdom */
import { jest } from '@jest/globals';
import { installVariantReport } from '../../src/browser/variant-report.js';

const originalFetch = globalThis.fetch;
const originalAlert = globalThis.alert;
const send = jest.fn();
const show = jest.fn();

beforeEach(() => {
  globalThis.fetch = send.mockReset();
  globalThis.alert = show.mockReset();
  sessionStorage.clear();
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.alert = originalAlert;
});

/**
 * Bind a report link with a legacy inline handler.
 * @param {string} [variant] Explicit variant for newly rendered pages.
 * @returns {() => unknown} Trigger a report click.
 */
function bind(variant) {
  const link = document.createElement('a');
  if (variant) link.dataset.variant = variant;
  link.onclick = () => {
    throw new Error('Legacy handler ran');
  };
  installVariantReport(link, '/p/123ab.html');
  return () => link.onclick(new MouseEvent('click'));
}

it.each([
  [201, 'Thanks for your report.'],
  [
    402,
    'Insufficient credits. Your report was not sent. Try again after shared credits reset at midnight UTC.',
  ],
  [409, 'This report has already been submitted.'],
  [503, 'Your report could not be submitted. Please try again later.'],
])('reports HTTP %i accurately', async (status, message) => {
  send.mockResolvedValue({ status, ok: status === 201 });
  await bind('5b')();
  expect(show.mock.calls).toEqual([[message]]);
  expect(JSON.parse(send.mock.calls[0][1].body).variant).toBe('5b');
});

it('replaces published handlers, prevents duplicate clicks and retries after a network error', async () => {
  send
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ok: true });
  const click = bind();
  await Promise.all([click(), click()]);
  expect(show.mock.calls).toEqual([
    ['Unable to confirm your report. Please try again later.'],
  ]);
  await click();
  expect(send).toHaveBeenCalledTimes(2);
  const bodies = send.mock.calls.map(([, request]) => JSON.parse(request.body));
  expect(bodies[0]).toEqual({
    variant: '123ab',
    anonymousReporterId: expect.any(String),
  });
  expect(bodies[1]).toEqual(bodies[0]);
  expect(show).toHaveBeenLastCalledWith('Thanks for your report.');
});

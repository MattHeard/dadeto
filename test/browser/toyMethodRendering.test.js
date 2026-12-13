import { jest } from '@jest/globals';
import { JSDOM } from 'jsdom';
import { generateBlogOuter } from '../../src/build/generator.js';
import { createDocumentHandle, dom } from '../../src/core/browser/document.js';
import {
  createInputDropdownHandler,
  handleDropdownChange,
} from '../../src/core/browser/toys.js';

const post = {
  key: 'TEST1',
  title: 'Method rendering',
  publicationDate: '2026-12-13',
  toy: { modulePath: './example.js', functionName: 'example' },
};

/**
 * Mount a generated toy with the browser DOM facade and no attached devices.
 * @returns {{window: import('jsdom').DOMWindow, article: HTMLElement}} Toy fixture.
 */
function mount() {
  const { window } = new JSDOM(generateBlogOuter({ posts: [post] }), {
    pretendToBeVisual: true,
  });
  const document = window.document;
  window.navigator.getGamepads = () => [];
  window.HTMLCanvasElement.prototype.getContext = () => null;
  createDocumentHandle({
    documentObj: document,
    windowObj: window,
    globalThisObj: window,
    navigatorObj: window.navigator,
    consoleObj: console,
  });
  return { window, article: document.querySelector('#TEST1') };
}

test('every input owns one widget outside the selector and releases it on change', () => {
  const { window, article } = mount();
  const select = article.querySelector('select.input');
  const box = select.closest('.value');
  const backing = box.querySelector('input');
  const change = createInputDropdownHandler(dom);
  const methods = Array.from(select.options, option => option.value);
  expect(methods).toHaveLength(18);
  let cleanup;
  for (const method of [...methods, ...methods.reverse()]) {
    select.value = method;
    change({ currentTarget: select });
    if (cleanup) expect(cleanup).toHaveBeenCalledTimes(1);
    expect(select.parentElement.children).toHaveLength(1);
    expect(box.children[1]).toBe(backing);
    expect(box.children).toHaveLength(method === 'text' ? 2 : 3);
    expect(backing.style.display === 'none').toBe(method !== 'text');
    cleanup =
      method === 'text' ? null : jest.spyOn(box.children[2], '_dispose');
  }
  window.close();
});

test('each output replaces its predecessor without disturbing the selector', () => {
  const { window, article } = mount();
  const select = article.querySelector('select.output');
  const host = article.querySelector('div.output');
  expect(select.options).toHaveLength(13);
  const content = JSON.stringify({
    width: 10,
    height: 10,
    ships: [],
    canonicalTransactions: [],
  });
  const data = () => ({ output: { TEST1: content } });
  for (const option of select.options) {
    select.value = option.value;
    const previous = host.firstElementChild;
    handleDropdownChange(select, data, dom);
    expect(host.children).toHaveLength(1);
    expect(host.firstElementChild).not.toBe(previous);
    expect(select.value).toBe(option.value);
  }
  select.value = 'ledger-ingest';
  handleDropdownChange(select, () => ({ output: { TEST1: '{}' } }), dom);
  expect(host.textContent).toContain('Choose a ledger result');
  window.close();
});

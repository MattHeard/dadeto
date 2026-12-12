import { describe, test, expect } from '@jest/globals';
import { headElement } from '../../src/build/head.js';

describe('headElement', () => {
  test('contains required meta tags', () => {
    const head = headElement();
    expect(head).toContain('<meta charset="UTF-8">');
    expect(head).toContain('<link rel="manifest" href="/site.webmanifest">');
  });

  test('includes style and script sections', () => {
    const head = headElement();
    expect(head.startsWith('<head>')).toBe(true);
    expect(head).toContain('<style>');
    expect(head).toContain('</style>');
    expect(head).toContain('<script type="module">');
    expect(head).toContain('window.addComponent');
    expect(head.trim().endsWith('</head>')).toBe(true);
  });

  test('contains page title', () => {
    const head = headElement();
    expect(head).toContain('<title>Matt Heard</title>');
    expect(head.length).toBeGreaterThan(0);
  });
});

describe('homepage grid measurements', () => {
  test.each([
    [24, '0px'],
    [24.5, '23.5px'],
    [173, '19px'],
    [0, '0px'],
  ])('fills the remaining row after %s pixels', async (height, expected) => {
    const { runInNewContext } = await import('node:vm');
    const script = headElement()
      .split('<script type="module">')[1]
      .split('</script>')[0];
    const properties = new Map([['--row-fill', '1px']]);
    const item = {
      style: {
        getPropertyValue: key => properties.get(key),
        setProperty: (key, value) => properties.set(key, value),
      },
      querySelector: () => null,
      matches: () => false,
    };
    const grid = { querySelectorAll: () => [item] };
    class ResizeObserver {
      constructor(callback) {
        this.callback = callback;
      }
      observe(target) {
        this.callback([{ target, borderBoxSize: [{ blockSize: height }] }]);
      }
    }
    runInNewContext(script, {
      document: { getElementById: () => grid },
      window: { ResizeObserver },
      ResizeObserver,
      getComputedStyle: () => ({ lineHeight: '24px' }),
    });
    expect(properties.get('--row-fill')).toBe(expected);
  });
});

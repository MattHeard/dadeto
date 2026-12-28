import { describe, expect, jest, test } from '@jest/globals';
import {
  appendCreatedChildren,
  createCanvasPresenter,
  createParsedJsonPresenter,
  createParsedPresenterElement,
  createParagraphElement,
  createPreFromContent,
  createPresenterRoot,
  createSectionWithHeading,
  createSectionWithRows,
  parsePresenterJsonObject,
  renderParsedPresenter,
} from '../../../../src/core/browser/presenters/browserPresentersCore.js';

/**
 * @returns {ReturnType<typeof createDom>} DOM adapter for the presenter tests.
 */
function createDom() {
  return {
    createElement: jest.fn(tag => ({ tag, children: [] })),
    setTextContent: jest.fn((element, text) => {
      element.textContent = text;
    }),
    setClassName: jest.fn((element, className) => {
      element.className = className;
    }),
    appendChild: jest.fn((parent, child) => {
      parent.children.push(child);
      return child;
    }),
  };
}

describe('browserPresentersCore', () => {
  test('creates and draws a canvas from typed dimensions and presentation values', () => {
    const dom = createDom();
    const context = {};
    const canvas = {
      width: 0,
      height: 0,
      style: {},
      getContext: jest.fn(() => context),
    };
    const root = { tag: 'div', children: [] };
    dom.createElement.mockImplementation(tag =>
      tag === 'canvas' ? canvas : root
    );
    const draw = jest.fn();

    expect(
      createCanvasPresenter({
        dom,
        dimensions: { width: 320, height: 180 },
        presentation: {
          rootClass: 'canvas-presenter',
          styles: { width: '100%' },
        },
        draw,
      })
    ).toBe(root);

    expect(root.className).toBe('canvas-presenter');
    expect(canvas).toMatchObject({ width: 320, height: 180 });
    expect(canvas.style.width).toBe('100%');
    expect(root.children).toEqual([canvas]);
    expect(draw).toHaveBeenCalledWith(context, canvas);
  });

  test('appends child builders in order and returns the parent for empty input', () => {
    const dom = createDom();
    const parent = { tag: 'div', children: [] };
    const first = { tag: 'span', children: [] };
    const second = { tag: 'p', children: [] };
    const events = [];

    expect(
      appendCreatedChildren(dom, parent, [
        () => {
          events.push('first');
          return first;
        },
        () => {
          events.push('second');
          return second;
        },
      ])
    ).toBe(parent);
    expect(events).toEqual(['first', 'second']);
    expect(parent.children).toEqual([first, second]);

    expect(appendCreatedChildren(dom, parent, [])).toBe(parent);
  });

  test('creates simple elements and section wrappers', () => {
    const dom = createDom();
    const pre = createPreFromContent('hello', dom);
    const paragraph = createParagraphElement('world', dom);
    const root = createPresenterRoot(dom, 'root');
    const section = createSectionWithHeading(dom, 'section', 'Title');
    const content = { tag: 'div', children: [] };
    const rows = createSectionWithRows({
      dom,
      className: 'rows',
      title: 'Rows',
      content,
    });

    expect(pre.textContent).toBe('hello');
    expect(pre.tag).toBe('pre');
    expect(paragraph.textContent).toBe('world');
    expect(paragraph.tag).toBe('p');
    expect(root.className).toBe('root');
    expect(root.tag).toBe('div');
    expect(section.className).toBe('section');
    expect(section.tag).toBe('section');
    expect(section.children[0].tag).toBe('h4');
    expect(rows.children).toContain(content);
  });

  test('renders parsed presenters and falls back when parsing fails', () => {
    const dom = createDom();
    const fallback = jest.fn((inputString, innerDom) => {
      expect(innerDom).toBe(dom);
      return { fallback: inputString };
    });
    const render = jest.fn(parsed => ({ parsed }));

    expect(
      renderParsedPresenter({
        inputString: '{"ok":true}',
        dom,
        parse: input => JSON.parse(input),
        render,
        createFallback: fallback,
      })
    ).toEqual({ parsed: { ok: true } });

    expect(
      createParsedPresenterElement({
        inputString: 'bad json',
        dom,
        parse: () => null,
        render,
        createFallback: fallback,
      })
    ).toEqual({ fallback: 'bad json' });

    const parsedJsonPresenter = createParsedJsonPresenter(parsed => ({
      parsed,
    }));
    expect(parsedJsonPresenter('{"ok":true}', dom)).toEqual({
      parsed: { ok: true },
    });
    expect(parsedJsonPresenter('not json', dom)).toEqual({
      textContent: 'not json',
      tag: 'pre',
      children: [],
    });
    expect(parsePresenterJsonObject('{"ok":true}')).toEqual({ ok: true });
    expect(parsePresenterJsonObject('not json')).toBeNull();
  });

  test('falls back when parsing returns an empty string-like value', () => {
    const dom = createDom();
    const fallback = jest.fn(() => ({ fallback: true }));
    const render = jest.fn(() => ({ rendered: true }));

    expect(
      renderParsedPresenter({
        inputString: '',
        dom,
        parse: () => '',
        render,
        createFallback: fallback,
      })
    ).toEqual({ fallback: true });
    expect(fallback).toHaveBeenCalledWith('', dom);
    expect(render).not.toHaveBeenCalled();
  });
});

test('keeps an unstyled canvas mounted when 2D rendering is unavailable', () => {
  const dom = createDom();
  const canvas = { getContext: jest.fn(() => null) };
  dom.createElement
    .mockReturnValueOnce({ children: [] })
    .mockReturnValueOnce(canvas);
  const draw = jest.fn();
  const root = createCanvasPresenter({
    dom,
    dimensions: { width: 20, height: 10 },
    presentation: { rootClass: 'preview' },
    draw,
  });
  expect(root.children).toEqual([canvas]);
  expect(canvas.getContext).toHaveBeenCalledWith('2d');
  expect(draw).not.toHaveBeenCalled();
});

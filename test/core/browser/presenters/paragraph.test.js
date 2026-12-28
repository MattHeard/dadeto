import { expect, test, jest } from '@jest/globals';
import { createParagraphElement } from '../../../../src/core/browser/presenters/browserPresentersCore.js';

test('the paragraph presenter writes literal text to the created paragraph', () => {
  const paragraph = {};
  const dom = {
    createElement: jest.fn(() => paragraph),
    setTextContent: jest.fn(),
  };
  expect(createParagraphElement('<hello>', dom)).toBe(paragraph);
  expect(dom.createElement).toHaveBeenCalledWith('p');
  expect(dom.setTextContent).toHaveBeenCalledWith(paragraph, '<hello>');
});

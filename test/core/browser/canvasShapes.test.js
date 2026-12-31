import {
  createRectShape,
  createRectShapeFromBounds,
} from '../../../src/logic/core/browser/canvasShapes.js';
test('both rectangle constructors preserve bounds and omit unrelated fields', () => {
  const shape = { x: -2, y: 0, width: 4, height: 3.5, fill: '#123456' };
  const expected = { type: 'rect', ...shape };
  expect(createRectShape({ ...shape, extra: true })).toStrictEqual(expected);
  expect(createRectShapeFromBounds([-2, 0, 4, 3.5], shape.fill)).toStrictEqual(
    expected
  );
});

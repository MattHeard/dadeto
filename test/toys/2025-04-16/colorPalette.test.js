import { describe, test, expect } from '@jest/globals';
import { generatePalette } from '../../../src/logic/boundary/browser/toys/2025-04-16/colorPalette.js';

describe('generatePalette (2025-04-16)', () => {
  test('returns default 5 colors when input is invalid', () => {
    const mockEnv = new Map([['getRandomNumber', () => 0]]);
    const result = JSON.parse(generatePalette('foo', mockEnv));
    expect(result.palette).toHaveLength(5);
    result.palette.forEach(color => {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    });
  });

  test('generates correct colors for input count', () => {
    let count = 0;
    const mockEnv = new Map([
      [
        'getRandomNumber',
        () => {
          const value = (count % 256) / 255;
          count++;
          return value;
        },
      ],
    ]);
    const result = JSON.parse(generatePalette('3', mockEnv));
    expect(result.palette).toEqual(['#000000', '#010101', '#020202']);
  });
});

test('uses the full byte range and truncates fractional counts', () => {
  const env = new Map([['getRandomNumber', () => 255 / 256]]);
  expect(generatePalette('1.9', env)).toBe('{"palette":["#ffffff"]}');
  expect(JSON.parse(generatePalette(0, env)).palette).toHaveLength(5);
  expect(generatePalette(-1, env)).toBe('{"palette":[]}');
});

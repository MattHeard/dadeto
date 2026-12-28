import { describe, it, expect } from '@jest/globals';
import { parseCsvLine } from '../../src/core/browser/toys/toys-core.js';
import { calculateVisibility } from '../../src/core/browser/toys/2025-12-05/calculateVisibility.js';
import { isNonNullObject } from '../../src/core/index.js';

describe('re-export coverage', () => {
  it('exposes the toy csv helpers', () => {
    expect(typeof parseCsvLine).toBe('function');
  });

  it('exposes calculateVisibility', () => {
    expect(typeof calculateVisibility).toBe('function');
  });

  it('exposes common core helpers', () => {
    expect(isNonNullObject({})).toBe(true);
  });
});

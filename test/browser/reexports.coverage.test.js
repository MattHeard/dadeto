import { describe, it, expect } from '@jest/globals';
import { parseCsvLine } from '../../src/core/browser/toys/toys-core.js';
import { calculateVisibility } from '../../src/core/browser/toys/2025-12-05/calculateVisibility.js';
import { isNonNullObject } from '../../src/core/index.js';
import {
  createDb,
  API_KEY_CREDIT_CREATE_DB_MARKER,
} from '../../src/core/cloud/get-api-key-credit/create-db.js';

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

  it('exposes createDb for api key credit', () => {
    expect(typeof createDb).toBe('function');
    expect(API_KEY_CREDIT_CREATE_DB_MARKER).toBe(true);
  });
});

import { describe, it, expect } from '@jest/globals';
import { parseCsvLine } from '../../src/core/browser/toys/toys-core.js';
import { calculateVisibility } from '../../src/core/browser/toys/2025-12-05/calculateVisibility.js';
import { isNonNullObject } from '../../src/core/commonCore.js';
import {
  createVerifyAdmin as createStatsVerifyAdmin,
  GENERATE_STATS_VERIFY_ADMIN_MARKER,
} from '../../src/core/cloud/generate-stats/verifyAdmin.js';
import {
  createVerifyAdmin as createMarkVerifyAdmin,
  MARK_VARIANT_DIRTY_VERIFY_ADMIN_MARKER,
} from '../../src/core/cloud/mark-variant-dirty/verifyAdmin.js';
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

  it('exposes verify admin helpers', () => {
    expect(typeof createStatsVerifyAdmin).toBe('function');
    expect(typeof createMarkVerifyAdmin).toBe('function');
    expect(GENERATE_STATS_VERIFY_ADMIN_MARKER).toBe(true);
    expect(MARK_VARIANT_DIRTY_VERIFY_ADMIN_MARKER).toBe(true);
  });

  it('exposes createDb for api key credit', () => {
    expect(typeof createDb).toBe('function');
    expect(API_KEY_CREDIT_CREATE_DB_MARKER).toBe(true);
  });
});

import { createDb } from '../../../../src/core/cloud/get-api-key-credit-v2/create-db.js';

describe('API key credit createDb', () => {
  it('uses named database configuration', () => {
    class Firestore {
      constructor(options) {
        this.options = options;
      }
    }
    expect(createDb(Firestore, { DATABASE_ID: 'credit-db' }).options).toEqual({
      databaseId: 'credit-db',
    });
  });

  it('uses default and fallback environment behavior', () => {
    class Firestore {
      constructor(options) {
        this.options = options;
      }
    }
    expect(
      createDb(Firestore, { DATABASE_ID: '(default)' }).options
    ).toBeUndefined();
    expect(
      createDb(Firestore, { DENDRITE_ENVIRONMENT: '   ' }).options
    ).toBeUndefined();
    expect(createDb(Firestore, { DATABASE_ID: 123 }).options).toBeUndefined();
  });
});

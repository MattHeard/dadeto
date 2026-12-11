import { jest } from '@jest/globals';

import {
  createCorsOptions,
  createGetModerationVariantResponder,
  createHandleCorsOrigin,
  getAllowedOrigins,
  isAllowedOrigin,
  productionOrigins,
  getModerationVariantTestUtils,
} from '../../../../src/core/cloud/get-moderation-variant/get-moderation-variant-core.js';

describe('getAllowedOrigins', () => {
  const allowEffects =
    /** @type {import('../../../../types/allow-effects').AllowEffects} */ ({});
  const logDebug = jest.fn();

  it('returns production origins in prod', () => {
    expect(
      getAllowedOrigins(
        allowEffects,
        { DENDRITE_ENVIRONMENT: 'prod' },
        logDebug
      )
    ).toEqual(productionOrigins);
  });

  it('returns playwright origin when targeting playwright environments', () => {
    expect(
      getAllowedOrigins(
        allowEffects,
        {
          DENDRITE_ENVIRONMENT: 't-1234',
          PLAYWRIGHT_ORIGIN: 'https://playwright.example',
        },
        logDebug
      )
    ).toEqual(['https://playwright.example']);
  });

  it('returns an empty list for test env when no override is supplied', () => {
    expect(
      getAllowedOrigins(
        allowEffects,
        { DENDRITE_ENVIRONMENT: 't-9876' },
        logDebug
      )
    ).toEqual([]);
  });

  it('throws for unsupported environments', () => {
    expect(() =>
      getAllowedOrigins(
        allowEffects,
        { DENDRITE_ENVIRONMENT: 'staging' },
        logDebug
      )
    ).toThrow(/Unsupported environment label/);
    expect(() => getAllowedOrigins(allowEffects, undefined, logDebug)).toThrow(
      /DENDRITE_ENVIRONMENT is required to resolve allowed origins/
    );
  });
});

describe('createHandleCorsOrigin', () => {
  it('approves origins that pass the predicate', () => {
    const handler = createHandleCorsOrigin(
      (origin, origins) => origin === origins[0],
      ['https://allowed.example']
    );

    handler('https://allowed.example', (error, allow) => {
      expect(error).toBeNull();
      expect(allow).toBe(true);
    });
  });

  it('rejects origins that fail the predicate', () => {
    const handler = createHandleCorsOrigin(() => false, productionOrigins);

    handler('https://blocked.example', error => {
      expect(error).toBeInstanceOf(Error);
      expect(error?.message).toBe('CORS');
    });
  });

  it('rejects a supplied origin when the whitelist is not an array', () => {
    expect(isAllowedOrigin('https://blocked.example', null)).toBe(false);
    expect(isAllowedOrigin(undefined, null)).toBe(true);
    expect(
      isAllowedOrigin('https://allowed.example', ['https://allowed.example'])
    ).toBe(true);
  });

  it('resolves the story through the complete reference parent chain', async () => {
    const storyRef = { path: 'stories/story-1' };
    const pagesCollection = { parent: storyRef };
    const pageRef = { parent: pagesCollection };
    const variantsCollection = { parent: pageRef };
    const variantRef = { parent: variantsCollection };

    expect(
      getModerationVariantTestUtils.extractPageFromVariant(variantRef)
    ).toBe(pageRef);
    expect(getModerationVariantTestUtils.extractParentFromPage(pageRef)).toBe(
      pagesCollection
    );
    expect(
      getModerationVariantTestUtils.extractStoryFromParent(pagesCollection)
    ).toBe(storyRef);
    expect(
      getModerationVariantTestUtils.resolveStoryRefFromVariant(variantRef)
    ).toBe(storyRef);
    expect(
      getModerationVariantTestUtils.resolveStoryRefFromVariant({})
    ).toBeNull();
    expect(
      getModerationVariantTestUtils.extractStoryDataFromSnapshot({
        data: () => null,
      })
    ).toEqual({});
    await expect(
      getModerationVariantTestUtils.fetchStoryTitle({})
    ).resolves.toBe('');
    expect(
      getModerationVariantTestUtils.extractVariantData({
        variantSnap: { data: () => null },
      })
    ).toEqual({});
  });
});

describe('createCorsOptions', () => {
  it('creates a GET-only cors configuration', () => {
    const origin = jest.fn();
    expect(createCorsOptions(origin)).toEqual({ origin, methods: ['GET'] });
  });
});

const token = 'encoded-token';

/**
 * Create a request stub that exposes an Express-style get accessor.
 * @param {string | undefined | null} header Authorization header returned by the accessor.
 * @returns {{ get: (name: string) => string | undefined }} Request stub that returns the supplied header.
 */
function createRequestWithGet(header) {
  return {
    get(name) {
      if (name === 'Authorization' || name === 'authorization') {
        return header;
      }
      return undefined;
    },
  };
}

/**
 * Create a request stub that exposes a headers map.
 * @param {Record<string, unknown>} headers Header map returned by the request object.
 * @returns {{ headers: Record<string, unknown> }} Request stub exposing the provided headers.
 */
function createRequestWithHeaders(headers) {
  return {
    headers,
    get(name) {
      const value = headers[name] ?? headers[name.toLowerCase()];
      if (Array.isArray(value)) {
        return value[0];
      }
      return value;
    },
  };
}

/**
 * Build a Firestore-like stub that resolves with the supplied snapshot.
 * @param {unknown} returnedSnap Snapshot returned when the nested get call resolves.
 * @returns {{
 *   collection: (name: string) => {
 *     doc: (id: string) => { get: () => Promise<unknown> };
 *   };
 * }} Firestore dependency stub.
 */
function createDb(returnedSnap) {
  return {
    collection(name) {
      expect(name).toBe('moderators');
      return {
        doc(id) {
          expect(id).toBe('moderator-uid');
          return {
            async get() {
              return returnedSnap;
            },
          };
        },
      };
    },
  };
}

describe('createGetModerationVariantResponder', () => {
  it('reserves the verified review before any document reads', async () => {
    const db = { collection: jest.fn() };
    const fundedRead = jest.fn(async () => ({ status: 402 }));
    const respond = createGetModerationVariantResponder({
      db,
      auth: { verifyIdToken: async () => ({ uid: 'reviewer' }) },
      fundedRead,
    });
    await respond({
      get: name => (name === 'Idempotency-Key' ? 'key' : 'Bearer valid'),
    });
    expect(fundedRead).toHaveBeenCalledWith(
      'reviewer',
      'key',
      expect.any(Function)
    );
    expect(db.collection).not.toHaveBeenCalled();
  });
  it('requires a Firestore-like dependency', () => {
    expect(() =>
      createGetModerationVariantResponder({
        db: null,
        auth: { verifyIdToken: jest.fn() },
      })
    ).toThrow(new TypeError('db must provide a collection method'));
  });

  it('requires an auth dependency that can verify tokens', () => {
    expect(() =>
      createGetModerationVariantResponder({
        db: { collection: jest.fn() },
        auth: null,
      })
    ).toThrow(new TypeError('auth.verifyIdToken must be a function'));
  });

  it('requires a Firestore dependency with a collection function', () => {
    expect(() =>
      createGetModerationVariantResponder({
        db: { collection: true },
        auth: { verifyIdToken: jest.fn() },
      })
    ).toThrow(new TypeError('db must provide a collection method'));
  });

  it('requires an auth dependency with a verifyIdToken function', () => {
    expect(() =>
      createGetModerationVariantResponder({
        db: { collection: jest.fn() },
        auth: { verifyIdToken: true },
      })
    ).toThrow(new TypeError('auth.verifyIdToken must be a function'));
  });

  it('returns a missing authorization response when no header is present', async () => {
    const db = { collection: jest.fn() };
    const auth = { verifyIdToken: jest.fn() };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(responder({ get: () => undefined })).resolves.toEqual({
      status: 401,
      body: 'Missing or invalid Authorization header',
    });
    expect(db.collection).not.toHaveBeenCalled();
    expect(auth.verifyIdToken).not.toHaveBeenCalled();

    await expect(responder({})).resolves.toEqual({
      status: 401,
      body: 'Missing or invalid Authorization header',
    });
  });

  it('treats non-bearer headers as missing authorization', async () => {
    const db = { collection: jest.fn() };
    const auth = { verifyIdToken: jest.fn() };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithGet('Basic credentials'))
    ).resolves.toEqual({
      status: 401,
      body: 'Missing or invalid Authorization header',
    });
    expect(db.collection).not.toHaveBeenCalled();
  });

  it('propagates verification errors while sanitizing messages', async () => {
    const db = { collection: jest.fn() };
    const auth = {
      verifyIdToken: jest.fn().mockRejectedValue(new Error('Token expired')),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(
        createRequestWithHeaders({ authorization: [`Bearer ${token}`] })
      )
    ).resolves.toEqual({
      status: 401,
      body: 'Token expired',
    });
    expect(db.collection).not.toHaveBeenCalled();
  });

  it('accepts lowercase authorization headers from the request getter', async () => {
    const db = { collection: jest.fn() };
    const auth = { verifyIdToken: jest.fn().mockResolvedValue({}) };
    const responder = createGetModerationVariantResponder({ db, auth });

    const request = {
      get(name) {
        if (name === 'Authorization') {
          return undefined;
        }
        if (name === 'authorization') {
          return `Bearer ${token}`;
        }
        return undefined;
      },
    };

    await expect(responder(request)).resolves.toEqual({
      status: 401,
      body: 'Invalid or expired token',
    });
    expect(db.collection).not.toHaveBeenCalled();
  });

  it('keeps Express-style getters bound to the request object', async () => {
    const db = { collection: jest.fn() };
    const auth = { verifyIdToken: jest.fn().mockResolvedValue({}) };
    const responder = createGetModerationVariantResponder({ db, auth });

    const request = {
      headers: {
        authorization: `Bearer ${token}`,
      },
      get(name) {
        return this.headers[name.toLowerCase()];
      },
    };

    await expect(responder(request)).resolves.toEqual({
      status: 401,
      body: 'Invalid or expired token',
    });
    expect(auth.verifyIdToken).toHaveBeenCalledWith(token);
  });

  it('falls back to the default message when verification errors are opaque', async () => {
    const db = { collection: jest.fn() };
    const auth = {
      verifyIdToken: jest.fn().mockRejectedValue({}),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(
        createRequestWithHeaders({ authorization: [`Bearer ${token}`] })
      )
    ).resolves.toEqual({
      status: 401,
      body: 'Invalid or expired token',
    });
    expect(db.collection).not.toHaveBeenCalled();
  });

  it('rejects tokens that do not yield a uid', async () => {
    const db = { collection: jest.fn() };
    const auth = { verifyIdToken: jest.fn().mockResolvedValue({}) };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: `Bearer ${token}` }))
    ).resolves.toEqual({
      status: 401,
      body: 'Invalid or expired token',
    });
    expect(db.collection).not.toHaveBeenCalled();
  });

  it('returns invalid token response when the decoded payload is falsy', async () => {
    const db = { collection: jest.fn() };
    const auth = { verifyIdToken: jest.fn().mockResolvedValue(null) };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ Authorization: `Bearer ${token}` }))
    ).resolves.toEqual({
      status: 401,
      body: 'Invalid or expired token',
    });
    expect(db.collection).not.toHaveBeenCalled();
  });

  it('ignores non-string headers in the header map', async () => {
    const db = { collection: jest.fn() };
    const auth = { verifyIdToken: jest.fn() };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: 123 }))
    ).resolves.toEqual({
      status: 401,
      body: 'Missing or invalid Authorization header',
    });
    expect(db.collection).not.toHaveBeenCalled();
  });
});

describe('createGetModerationVariantResponder moderator lookup', () => {
  it('returns no job when the moderator document is missing', async () => {
    const moderatorSnap = { exists: false };
    const db = createDb(moderatorSnap);
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ Authorization: `Bearer ${token}` }))
    ).resolves.toEqual({ status: 404, body: 'No moderation job' });
  });

  it('returns no job when the moderator snapshot cannot be read', async () => {
    const db = createDb(undefined);
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: `Bearer ${token}` }))
    ).resolves.toEqual({ status: 404, body: 'No moderation job' });
  });

  it('returns no job when the moderator lacks an assigned variant', async () => {
    const moderatorSnap = {
      exists: true,
      data: () => ({}),
    };
    const db = createDb(moderatorSnap);
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(
        createRequestWithHeaders({ authorization: [`Bearer ${token}`] })
      )
    ).resolves.toEqual({ status: 404, body: 'No moderation job' });
  });

  it('returns no job when the moderator document has no data', async () => {
    const moderatorSnap = {
      exists: true,
      data: () => undefined,
    };
    const db = createDb(moderatorSnap);
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ Authorization: `Bearer ${token}` }))
    ).resolves.toEqual({ status: 404, body: 'No moderation job' });
  });

  it('propagates variant level errors from Firestore', async () => {
    const variantNotFoundResponse = { status: 404, body: 'Variant not found' };
    const moderatorSnap = {
      exists: true,
      data: () => ({
        variant: {
          async get() {
            return { exists: false };
          },
        },
      }),
    };
    const db = createDb(moderatorSnap);
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: `Bearer ${token}` }))
    ).resolves.toEqual(variantNotFoundResponse);
  });

  it('prefers header maps when the request getter does not return a string', async () => {
    const db = { collection: jest.fn() };
    const auth = { verifyIdToken: jest.fn().mockResolvedValue({}) };
    const responder = createGetModerationVariantResponder({ db, auth });

    const request = {
      get: () => 42,
      headers: { authorization: `Bearer ${token}` },
    };

    await expect(responder(request)).resolves.toEqual({
      status: 401,
      body: 'Missing or invalid Authorization header',
    });
    expect(db.collection).not.toHaveBeenCalled();
  });

  it('treats empty authorization arrays as missing headers', async () => {
    const db = { collection: jest.fn() };
    const auth = { verifyIdToken: jest.fn() };
    const responder = createGetModerationVariantResponder({ db, auth });

    const request = createRequestWithHeaders({ authorization: [] });

    await expect(responder(request)).resolves.toEqual({
      status: 401,
      body: 'Missing or invalid Authorization header',
    });
    expect(db.collection).not.toHaveBeenCalled();
  });
});

describe('createGetModerationVariantResponder normalized stories', () => {
  it('returns the normalized story when all Firestore documents exist', async () => {
    const storySnap = {
      exists: true,
      data: () => ({ title: 'Story Title' }),
    };
    const storyRef = {
      async get() {
        return storySnap;
      },
    };
    const pageRef = {
      parent: {
        parent: storyRef,
      },
    };
    const variantSnap = {
      exists: true,
      data: () => ({ content: 'Narrative', author: 'Author' }),
    };
    const variantRef = {
      async get() {
        return variantSnap;
      },
      collection(name) {
        expect(name).toBe('options');
        return {
          async get() {
            return {
              docs: [
                {
                  data: () => ({ content: 'With target', targetPageNumber: 7 }),
                },
                { data: () => ({ content: 'Without target' }) },
              ],
            };
          },
        };
      },
      parent: {
        parent: pageRef,
      },
    };
    const moderatorSnap = {
      exists: true,
      data: () => ({ variant: variantRef }),
    };
    const db = createDb(moderatorSnap);
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: `Bearer ${token}` }))
    ).resolves.toEqual({
      status: 200,
      body: {
        title: 'Story Title',
        content: 'Narrative',
        author: 'Author',
        options: [
          { content: 'With target', targetPageNumber: 7 },
          { content: 'Without target' },
        ],
      },
    });
  });
});

describe('createGetModerationVariantResponder string paths', () => {
  it('resolves string variant paths from seeded moderator assignments', async () => {
    const storySnap = {
      exists: true,
      data: () => ({ title: 'Story Title' }),
    };
    const storyRef = {
      async get() {
        return storySnap;
      },
    };
    const pageRef = {
      parent: {
        parent: storyRef,
      },
    };
    const variantSnap = {
      exists: true,
      data: () => ({ content: 'Seeded narrative', author: 'Fixture Author' }),
    };
    const variantRef = {
      async get() {
        return variantSnap;
      },
      collection(name) {
        expect(name).toBe('options');
        return {
          async get() {
            return { docs: [] };
          },
        };
      },
      parent: {
        parent: pageRef,
      },
    };
    const moderatorSnap = {
      exists: true,
      data: () => ({ variant: 'stories/story-1/pages/1/variants/a' }),
    };
    const db = {
      ...createDb(moderatorSnap),
      doc: jest.fn(path => {
        expect(path).toBe('stories/story-1/pages/1/variants/a');
        return variantRef;
      }),
    };
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: `Bearer ${token}` }))
    ).resolves.toEqual({
      status: 200,
      body: {
        title: 'Story Title',
        content: 'Seeded narrative',
        author: 'Fixture Author',
        options: [],
      },
    });
    expect(db.doc).toHaveBeenCalledWith('stories/story-1/pages/1/variants/a');
  });

  it('returns no job when a string variant path is blank', async () => {
    const moderatorSnap = {
      exists: true,
      data: () => ({ variant: '   ' }),
    };
    const db = {
      ...createDb(moderatorSnap),
      doc: jest.fn(),
    };
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: `Bearer ${token}` }))
    ).resolves.toEqual({
      status: 404,
      body: 'No moderation job',
    });
    expect(db.doc).not.toHaveBeenCalled();
  });

  it('returns no job when a string variant path cannot be resolved', async () => {
    const moderatorSnap = {
      exists: true,
      data: () => ({ variant: 'stories/story-1/pages/1/variants/a' }),
    };
    const db = createDb(moderatorSnap);
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: `Bearer ${token}` }))
    ).resolves.toEqual({
      status: 404,
      body: 'No moderation job',
    });
  });

  it('falls back to defaults when variant data is missing', async () => {
    const storySnap = {
      exists: true,
      data: () => ({ title: 'Story Title' }),
    };
    const storyRef = {
      async get() {
        return storySnap;
      },
    };
    const variantSnap = {
      exists: true,
      data: () => ({}),
    };
    const pageRef = {
      parent: {
        parent: storyRef,
      },
    };
    const variantRef = {
      async get() {
        return variantSnap;
      },
      collection(name) {
        expect(name).toBe('options');
        return {
          async get() {
            return {
              docs: [
                {
                  data: () => null,
                },
              ],
            };
          },
        };
      },
      parent: {
        parent: pageRef,
      },
    };
    const moderatorSnap = {
      exists: true,
      data: () => ({ variant: variantRef }),
    };
    const db = createDb(moderatorSnap);
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: `Bearer ${token}` }))
    ).resolves.toEqual({
      status: 200,
      body: {
        title: 'Story Title',
        content: '',
        author: '',
        options: [{ content: '' }],
      },
    });
  });

  it('returns no job when the moderator record is missing a variant reference', async () => {
    const moderatorSnap = {
      exists: true,
      data: () => ({}),
    };
    const db = createDb(moderatorSnap);
    const auth = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'moderator-uid' }),
    };
    const responder = createGetModerationVariantResponder({ db, auth });

    await expect(
      responder(createRequestWithHeaders({ authorization: `Bearer ${token}` }))
    ).resolves.toEqual({
      status: 404,
      body: 'No moderation job',
    });
  });
});

it('re-exports the shared origin predicate', () => {
  expect(typeof isAllowedOrigin).toBe('function');
});

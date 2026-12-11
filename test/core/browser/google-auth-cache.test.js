import { describe, expect, it, jest } from '@jest/globals';
import {
  fetchAuthorUuidFromApi,
  getCachedAuthorUuid,
  installAuthorUuidCaching,
  refreshCachedAuthorUuid,
  setCachedAuthorUuid,
} from '../../../src/core/browser/google-auth-cache.js';

const permission = Object.freeze({});
const bindEffectBoundary = handler => handler(permission);

/**
 * @returns {{ store: Record<string, string>, getItem: (key: string) => string | null, setItem: (key: string, value: string) => void, removeItem: (key: string) => void }} Storage double.
 */
function createStorage() {
  return {
    store: {},
    getItem(key) {
      if (Object.prototype.hasOwnProperty.call(this.store, key)) {
        return this.store[key];
      }
      return null;
    },
    setItem(permissionOrKey, keyOrValue, explicitValue) {
      const key = explicitValue === undefined ? permissionOrKey : keyOrValue;
      const value = explicitValue === undefined ? keyOrValue : explicitValue;
      this.store[key] = value;
    },
    removeItem(permissionOrKey, explicitKey) {
      const key = explicitKey ?? permissionOrKey;
      delete this.store[key];
    },
  };
}

describe('google-auth-cache', () => {
  it('starts a new profile attempt after a funding denial', async () => {
    const send = jest.fn(async () => ({ ok: false, status: 402 }));
    await fetchAuthorUuidFromApi(permission, send, '/profile', 'denied');
    await fetchAuthorUuidFromApi(permission, send, '/profile', 'denied');
    const keys = send.mock.calls.map(
      call => call[2].headers['Idempotency-Key']
    );
    expect(keys[0]).not.toBe(keys[1]);
  });
  it('retains JSON receiver and three lazy UUID reads for an accepted payload', async () => {
    let reads = 0;
    const payload = {
      get uuid() {
        reads += 1;
        return ['initial', 'present', 'returned'][reads - 1];
      },
    };
    const response = {
      ok: true,
      json() {
        expect(this).toBe(response);
        return Promise.resolve(payload);
      },
    };
    await expect(
      fetchAuthorUuidFromApi(
        permission,
        async () => response,
        '/author',
        'token'
      )
    ).resolves.toBe('returned');
    expect(reads).toBe(3);
  });

  it('normalizes asynchronous JSON failures without swallowing synchronous fetch throws', async () => {
    await expect(
      fetchAuthorUuidFromApi(
        permission,
        async () => ({
          ok: true,
          json: async () => {
            throw new Error('invalid JSON');
          },
        }),
        '/author',
        'token'
      )
    ).resolves.toBeNull();
    await expect(
      fetchAuthorUuidFromApi(
        permission,
        () => {
          throw new Error('synchronous fetch');
        },
        '/author',
        'token'
      )
    ).rejects.toThrow('synchronous fetch');
  });
  it('stores and clears the cached author uuid', () => {
    const storage = createStorage();
    setCachedAuthorUuid(permission, storage, 'author-1');
    expect(getCachedAuthorUuid(storage)).toBe('author-1');
    setCachedAuthorUuid(permission, storage, null);
    expect(getCachedAuthorUuid(storage)).toBeNull();
  });

  it('uses the author_uuid storage key and clears empty values', () => {
    const storage = {
      getItem: jest.fn().mockReturnValue('author-1'),
      setItem: jest.fn(),
      removeItem: jest.fn(),
    };

    expect(getCachedAuthorUuid(storage)).toBe('author-1');
    setCachedAuthorUuid(permission, storage, 'author-2');
    expect(storage.setItem).toHaveBeenCalledWith(
      permission,
      'author_uuid',
      'author-2'
    );
    setCachedAuthorUuid(permission, storage, '');
    expect(storage.removeItem).toHaveBeenCalledWith(permission, 'author_uuid');
  });

  it('falls back to sessionStorage when no storage is provided', () => {
    const sessionStorage = createStorage();
    const previousSessionStorage = globalThis.sessionStorage;
    globalThis.sessionStorage = sessionStorage;
    try {
      expect(getCachedAuthorUuid()).toBeNull();
      setCachedAuthorUuid(permission, sessionStorage, 'author-4');
      expect(getCachedAuthorUuid()).toBe('author-4');
      setCachedAuthorUuid(permission, sessionStorage, null);
      expect(getCachedAuthorUuid()).toBeNull();
    } finally {
      globalThis.sessionStorage = previousSessionStorage;
    }
  });

  it('handles missing urls, bad responses, and valid payloads', async () => {
    const fetchFn = jest.fn();
    await expect(
      fetchAuthorUuidFromApi(permission, fetchFn, '', 'token')
    ).resolves.toBeNull();

    const badResponseJson = jest.fn().mockResolvedValue({ uuid: 'ignored' });
    fetchFn.mockResolvedValueOnce({ ok: false, json: badResponseJson });
    await expect(
      fetchAuthorUuidFromApi(permission, fetchFn, '/author', 'token')
    ).resolves.toBeNull();
    expect(badResponseJson).not.toHaveBeenCalled();
    const failedKey = fetchFn.mock.lastCall[2].headers['Idempotency-Key'];

    fetchFn.mockResolvedValueOnce({
      ok: true,
      json: jest.fn().mockResolvedValue({ uuid: 'author-2' }),
    });
    await expect(
      fetchAuthorUuidFromApi(permission, fetchFn, '/author', 'token')
    ).resolves.toBe('author-2');
    expect(fetchFn).toHaveBeenLastCalledWith(permission, '/author', {
      headers: { Authorization: 'Bearer token', 'Idempotency-Key': failedKey },
    });

    for (const payload of [null, {}, { uuid: 42 }, { uuid: '' }]) {
      fetchFn.mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue(payload),
      });
      await expect(
        fetchAuthorUuidFromApi(permission, fetchFn, '/author', 'token')
      ).resolves.toBeNull();
    }

    fetchFn.mockRejectedValueOnce(new Error('network'));
    await expect(
      fetchAuthorUuidFromApi(permission, fetchFn, '/author', 'token')
    ).resolves.toBeNull();
  });

  it('refreshes an uncached author uuid and reuses cached or absent tokens', async () => {
    const storage = createStorage();
    const fetchFn = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({ uuid: 'author-refresh' }),
    });
    storage.setItem('id_token', 'token');
    await expect(
      refreshCachedAuthorUuid({
        storage,
        fetchFn,
        bindEffectBoundary,
        getAuthorUuidUrl: jest.fn().mockResolvedValue('/author'),
      })
    ).resolves.toBe('author-refresh');

    await expect(
      refreshCachedAuthorUuid({
        storage,
        fetchFn,
        bindEffectBoundary,
        getAuthorUuidUrl: jest.fn(),
      })
    ).resolves.toBe('author-refresh');

    const previousSessionStorage = globalThis.sessionStorage;
    globalThis.sessionStorage = storage;
    try {
      await expect(
        refreshCachedAuthorUuid({
          storage,
          fetchFn,
          bindEffectBoundary,
          getAuthorUuidUrl: jest.fn(),
        })
      ).resolves.toBe('author-refresh');
    } finally {
      globalThis.sessionStorage = previousSessionStorage;
    }

    storage.removeItem('id_token');
    storage.removeItem('author_uuid');
    await expect(
      refreshCachedAuthorUuid({
        storage,
        fetchFn,
        bindEffectBoundary,
        getAuthorUuidUrl: jest.fn(),
      })
    ).resolves.toBeNull();
  });

  it('caches author uuid on sign in and clears it on sign out', async () => {
    const storage = createStorage();
    const onSignIn = jest.fn();
    const originalSignOut = jest.fn().mockResolvedValue(undefined);
    let onSignInHandler;
    const handle = installAuthorUuidCaching(
      {
        initGoogleSignIn: options => {
          onSignInHandler = options.onSignIn;
        },
        signOut: originalSignOut,
      },
      storage,
      {
        fetchFn: jest.fn().mockResolvedValue({
          ok: true,
          json: jest.fn().mockResolvedValue({ uuid: 'author-3' }),
        }),
        getAuthorUuidUrl: jest.fn().mockResolvedValue('/author'),
      },
      {
        isInternalOrigin: () => false,
        bindEffectBoundary,
      }
    );

    await handle.initGoogleSignIn({ onSignIn });
    await onSignInHandler('token-1');
    expect(getCachedAuthorUuid(storage)).toBe('author-3');
    expect(onSignIn).toHaveBeenCalledWith('token-1');

    await handle.signOut();
    expect(getCachedAuthorUuid(storage)).toBeNull();
    expect(originalSignOut).toHaveBeenCalled();

    const bareHandle = installAuthorUuidCaching(
      {
        initGoogleSignIn: options => {
          onSignInHandler = options.onSignIn;
        },
        signOut: jest.fn().mockResolvedValue(undefined),
      },
      createStorage(),
      {
        fetchFn: jest.fn().mockResolvedValue({
          ok: true,
          json: jest.fn().mockResolvedValue({}),
        }),
        getAuthorUuidUrl: jest.fn().mockResolvedValue('/author'),
      },
      {
        isInternalOrigin: () => false,
        bindEffectBoundary,
      }
    );

    await bareHandle.initGoogleSignIn({});
    await onSignInHandler('token-2');

    await bareHandle.initGoogleSignIn(null);
    await onSignInHandler('token-3');
  });

  it('does not install the google sign-in wrapper on internal origins', () => {
    const initGoogleSignIn = jest.fn();
    const handle = installAuthorUuidCaching(
      {
        initGoogleSignIn,
        signOut: jest.fn().mockResolvedValue(undefined),
      },
      createStorage(),
      {
        fetchFn: jest.fn(),
        getAuthorUuidUrl: jest.fn(),
      },
      {
        isInternalOrigin: () => true,
        bindEffectBoundary,
      }
    );

    handle.initGoogleSignIn();

    expect(initGoogleSignIn).not.toHaveBeenCalled();
  });

  it('clears permission-aware storage when signing out', async () => {
    const sessionStorage = createStorage();
    sessionStorage.setItem('author_uuid', 'author-session');
    const previousSessionStorage = globalThis.sessionStorage;
    globalThis.sessionStorage = sessionStorage;
    const signOut = jest.fn().mockResolvedValue(undefined);
    try {
      const handle = installAuthorUuidCaching(
        {
          initGoogleSignIn: jest.fn(),
          signOut,
        },
        sessionStorage,
        {
          fetchFn: jest.fn(),
          getAuthorUuidUrl: jest.fn(),
        },
        {
          isInternalOrigin: () => true,
          bindEffectBoundary,
        }
      );

      await handle.signOut();
      expect(signOut).toHaveBeenCalled();
      expect(getCachedAuthorUuid()).toBeNull();
    } finally {
      globalThis.sessionStorage = previousSessionStorage;
    }
  });
});

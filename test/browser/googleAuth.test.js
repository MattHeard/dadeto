import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

let auth;
let getBillingToken;
jest.unstable_mockModule('../mocks/firebase-auth.js', () => ({
  getAuth: () => auth,
  GoogleAuthProvider: { credential: () => ({}) },
  signInWithCredential: async () => ({
    user: { getIdToken: async () => 'firebase-token' },
  }),
}));

let initGoogleSignIn;
let signOut;
let getIdToken;
let isAdmin;
let getAuthorUuid;
const publicBrowserGoogleAuthPath = fileURLToPath(
  new URL('../../src/browser/googleAuth.js', import.meta.url)
);

describe('googleAuth', () => {
  beforeEach(async () => {
    jest.resetModules();
    auth = { signOut: async () => {}, authStateReady: jest.fn(async () => {}) };
    global.sessionStorage ??= {
      store: {},
      getItem(key) {
        return this.store[key] || null;
      },
      setItem(key, value) {
        this.store[key] = value;
      },
      removeItem(key) {
        delete this.store[key];
      },
      clear() {
        this.store = {};
      },
    };
    sessionStorage.clear();
    global.window = { google: undefined };
    global.google = undefined;
    global.location = { hostname: 'localhost' };
    globalThis.location = global.location;
    global.window.matchMedia = jest.fn().mockReturnValue({
      matches: false,
      addEventListener: jest.fn(),
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({ getAuthorUuidUrl: '/author-uuid' }),
    });
    const el = { innerHTML: '' };
    global.document = {
      getElementById: jest.fn().mockReturnValue(el),
      querySelectorAll: jest.fn().mockReturnValue([el]),
    };
    global.atob = str => Buffer.from(str, 'base64').toString('binary');
    ({
      getBillingToken,
      initGoogleSignIn,
      signOut,
      getIdToken,
      isAdmin,
      getAuthorUuid,
    } = await import('../../src/browser/googleAuth.js'));
  });

  const cached =
    'header.' + Buffer.from('{"sub":"buyer"}').toString('base64url') + '.sig';

  it('waits for Firebase restoration and forces refresh before checkout', async () => {
    sessionStorage.setItem('id_token', cached);
    const user = { uid: 'buyer', getIdToken: jest.fn(async () => 'fresh') };
    auth.authStateReady.mockImplementation(async () => {
      auth.currentUser = user;
    });
    expect(await getBillingToken(true)).toBe('fresh');
    expect(user.getIdToken).toHaveBeenCalledWith(true);
    expect(await getBillingToken()).toBe('fresh');
    expect(user.getIdToken).toHaveBeenLastCalledWith(false);
  });

  it('rejects missing, mismatched and expired sessions without a cached fallback', async () => {
    sessionStorage.setItem('id_token', cached);
    expect(await getBillingToken(true)).toBeNull();
    auth.currentUser = { uid: 'other', getIdToken: jest.fn() };
    expect(await getBillingToken(true)).toBeNull();
    expect(auth.currentUser.getIdToken).not.toHaveBeenCalled();
    auth.currentUser.uid = 'buyer';
    auth.currentUser.getIdToken.mockRejectedValue(new Error('expired'));
    expect(await getBillingToken(true)).toBeNull();
  });

  it('discards a refresh racing sign-out', async () => {
    sessionStorage.setItem('id_token', cached);
    auth.currentUser = {
      uid: 'buyer',
      getIdToken: async () => {
        sessionStorage.clear();
        return 'fresh';
      },
    };
    expect(await getBillingToken(true)).toBeNull();
  });

  it('logs an error when google object is missing', () => {
    console.error = jest.fn();
    initGoogleSignIn();
    expect(console.error).toHaveBeenCalledWith(
      'Google Identity script missing'
    );
  });

  it('persists the Firebase session after Google sign-in and clears it on logout', async () => {
    const initialize = jest.fn();
    global.window.google = {
      accounts: {
        id: {
          initialize,
          renderButton: jest.fn(),
          disableAutoSelect: jest.fn(),
        },
      },
    };
    const onSignIn = jest.fn();
    await initGoogleSignIn({ onSignIn });
    await initialize.mock.calls[0][0].callback({
      credential: 'google-credential',
    });
    await new Promise(resolve => setImmediate(resolve));
    expect(getIdToken()).toBe('firebase-token');
    expect(onSignIn).toHaveBeenCalledWith('firebase-token');
    await signOut();
    expect(sessionStorage.getItem('id_token')).toBeNull();
  });

  it('signOut clears token and disables auto select', async () => {
    const disableAutoSelect = jest.fn();
    global.window.google = { accounts: { id: { disableAutoSelect } } };
    global.google = global.window.google;
    sessionStorage.setItem('id_token', 'tok');
    sessionStorage.setItem('author_uuid', 'author-1');
    await signOut();
    expect(sessionStorage.getItem('id_token')).toBeNull();
    expect(sessionStorage.getItem('author_uuid')).toBeNull();
    expect(disableAutoSelect).toHaveBeenCalled();
  });

  it('exports the cached author uuid helper used by header links', () => {
    sessionStorage.setItem('author_uuid', 'author-1');

    expect(getAuthorUuid()).toBe('author-1');
  });

  it('exports the cached ID token helper used by static pages', () => {
    sessionStorage.setItem('id_token', 'tok');

    expect(getIdToken()).toBe('tok');
  });

  it('exports the admin token helper used by static pages', () => {
    const payload = Buffer.from(
      JSON.stringify({ sub: 'qcYSrXTaj1MZUoFsAloBwT86GNM2' })
    )
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    sessionStorage.setItem('id_token', `header.${payload}.signature`);

    expect(isAdmin()).toBe(true);
  });

  it('renders the correct theme and updates on scheme change', () => {
    const renderButton = jest.fn();
    const listeners = {};
    const mql = {
      matches: false,
      addEventListener: (ev, cb) => {
        listeners[ev] = cb;
      },
    };
    const el = { innerHTML: '' };
    global.document.getElementById.mockReturnValue(el);
    global.document.querySelectorAll.mockReturnValue([el]);
    global.window = {
      google: { accounts: { id: { initialize: jest.fn(), renderButton } } },
      matchMedia: jest.fn().mockReturnValue(mql),
    };
    global.google = global.window.google;
    initGoogleSignIn();
    expect(renderButton).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ theme: 'filled_blue' })
    );
    renderButton.mockClear();
    mql.matches = true;
    listeners.change();
    expect(renderButton).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ theme: 'filled_black' })
    );
  });

  it('skips Google sign-in on the internal Playwright origin', async () => {
    const init = jest.fn();
    global.location = { hostname: '10.132.0.54' };
    globalThis.location = global.location;
    global.window.matchMedia = jest.fn().mockReturnValue({
      matches: false,
      addEventListener: jest.fn(),
    });
    global.window.google = {
      accounts: { id: { initialize: init, renderButton: jest.fn() } },
    };
    global.google = global.window.google;

    await initGoogleSignIn();

    expect(init).not.toHaveBeenCalled();
  });

  it('keeps the browser auth entrypoint aligned with the internal origin guard', () => {
    const publicBrowserGoogleAuth = readFileSync(
      publicBrowserGoogleAuthPath,
      'utf8'
    );

    expect(publicBrowserGoogleAuth).toContain('isInternalOrigin: () =>');
    expect(publicBrowserGoogleAuth).toContain(
      'if (isInternalPlaywrightOrigin(globalThis))'
    );
    expect(publicBrowserGoogleAuth).toContain(
      'return handle.initGoogleSignIn(options);'
    );
    expect(publicBrowserGoogleAuth).toContain('installAuthorUuidCaching');
  });

  it('keeps the installed author UUID loader callable for credential callbacks', () => {
    const source = readFileSync(publicBrowserGoogleAuthPath, 'utf8');

    expect(source).toContain('getAuthorUuidUrl: () =>');
    expect(source).toContain(
      "loadStaticConfig().then(config => config.getAuthorUuidUrl || '')"
    );
  });
});

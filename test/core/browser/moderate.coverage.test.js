import { describe, expect, it, jest, beforeEach } from '@jest/globals';

let mockConfig = { disableGoogleSignIn: true };
let mockToken = null;
const mockAuthedFetch = jest.fn(async () => ({
  title: 'Title',
  content: 'Content',
}));
let mockSignInInit;
let mockSignInOptions;
const mockSignOut = jest.fn();
let mockDocument;
const mockFetch = jest.fn(async () => ({ ok: true, json: async () => ({}) }));
let mockIntervalCallback;
let mockLoadDeps;
let mockAllowNoToken = false;
let mockIsAdmin = true;
let mockBeaconOptions;
let mockErrorLog;
let mockBeaconPath;
let mockEndpointLogger;

jest.unstable_mockModule(
  '../../../src/core/browser/load-static-config-core.js',
  () => ({
    createLoadStaticConfig: deps => {
      mockLoadDeps = deps;
      return async () => mockConfig;
    },
  })
);
jest.unstable_mockModule(
  '../../../src/core/browser/moderation/authedFetch.js',
  () => ({
    createAuthedFetch: deps => async (url, init) => {
      if (!mockToken && !mockAllowNoToken) throw new Error('not signed in');
      const override = mockAuthedFetch(url, init);
      if (url === '/submit') return override;
      const response = await deps.bindEffectBoundary(permission =>
        deps.fetchJson(permission, url, init)
      );
      return response.json();
    },
  })
);
jest.unstable_mockModule(
  '../../../src/core/browser/moderation/endpoints.js',
  () => ({
    DEFAULT_MODERATION_ENDPOINTS: {},
    createGetModerationEndpointsFromStaticConfig: (
      _loadConfig,
      _defaults,
      logger
    ) => {
      mockEndpointLogger = logger;
      return async () => ({
        getModerationVariantUrl: '/variant',
        assignModerationJobUrl: '/assign',
        submitModerationRatingUrl: '/submit',
      });
    },
  })
);
jest.unstable_mockModule('../../../src/core/browser/browser-core.js', () => ({
  getIdToken: () => mockToken,
}));
jest.unstable_mockModule('../../../src/core/browser/document.js', () => ({
  dom: {
    setInterval: callback => {
      mockIntervalCallback = callback;
      return 'interval';
    },
    clearInterval: jest.fn(),
  },
}));
jest.unstable_mockModule('../../../src/core/browser/admin-core.js', () => ({
  setupFirebase: jest.fn(),
  createGoogleSignInInit: options => {
    mockSignInOptions = options;
    return options => {
      mockSignInInit = options;
    };
  },
  createSignOut: () => jest.fn(mockSignOut),
  isAdminWithDeps: () => mockIsAdmin,
}));
jest.unstable_mockModule('../../../src/core/browser/error-beacon.js', () => ({
  createErrorBeaconSendBeaconReporter: (bind, sendBeacon, path) => {
    mockBeaconPath = path;
    return payload =>
      bind(permission => sendBeacon(permission, path, JSON.stringify(payload)));
  },
  createErrorBeaconHandlers: jest.fn(options => {
    mockBeaconOptions = options;
    options.getUrl();
    options.getUserAgent();
    options.getNow();
    mockErrorLog = jest.fn();
    return { logError: mockErrorLog };
  }),
}));
jest.unstable_mockModule(
  'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js',
  () => ({
    getAuth: jest.fn(),
    GoogleAuthProvider: jest.fn(),
    signInWithCredential: jest.fn(),
  })
);
jest.unstable_mockModule(
  'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js',
  () => ({
    initializeApp: jest.fn(),
  })
);

const {
  createModerateHandle: createModerateHandleCore,
  authedFetch,
  startAnimation,
  assignJob,
  resetModerationUi,
  submitRating,
  loadVariant,
  getInitGoogleSignInHandler,
  getSignOutHandler,
  isAdmin,
} = await import('../../../src/core/browser/moderate.js');

const permission = Object.freeze({});
const createModerateHandle = (dependencies = {}) =>
  createModerateHandleCore({
    ...dependencies,
    consoleObj: dependencies.consoleObj ?? console,
    bindEffectBoundary:
      dependencies.bindEffectBoundary ?? (handler => handler(permission)),
    fetchFn:
      dependencies.fetchFn === undefined
        ? undefined
        : (_permission, ...args) =>
            (dependencies.fetchFn ?? mockFetch)(...args),
    effectFetchFn:
      dependencies.effectFetchFn ??
      (async (_permission, url, init) => {
        if (url === '/submit') {
          await mockAuthedFetch(url, init);
          return { ok: true, status: 200, json: async () => ({}) };
        }
        return (dependencies.fetchFn ?? mockFetch)(url, init);
      }),
  });

/** @returns {Document} Test document. */
function makeDocument() {
  const elements = new Map();
  const make = id => ({
    id,
    style: {},
    classList: { add: jest.fn(), remove: jest.fn() },
    addEventListener: jest.fn(),
    appendChild: jest.fn(),
    querySelectorAll: jest.fn(() => []),
    innerHTML: '',
    textContent: '',
  });
  ['approveBtn', 'rejectBtn', 'pageContent', 'fetching', 'saving'].forEach(id =>
    elements.set(id, make(id))
  );
  return {
    body: make('body'),
    createElement: tag => make(tag),
    getElementById: id => elements.get(id) ?? null,
    querySelectorAll: jest.fn(selector => {
      if (['#signoutWrap', '#signinButton', '.admin-link'].includes(selector)) {
        return [make('query')];
      }
      return [];
    }),
    elements,
  };
}

mockLoadDeps.warn('initial warning', new Error('initial warning'));
mockEndpointLogger.error('initial endpoint error');
mockBeaconOptions.logError('initial beacon error');

/**
 *
 * @param handle
 */
/**
 * @param {() => Promise<void>} handle Initialized moderation handle.
 * @returns {Promise<void>} Completion promise for fallback coverage.
 */
async function exerciseFallbackDocuments(handle) {
  mockFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
  mockToken = 'token';
  const sparseDocument = {
    body: { classList: { add: jest.fn() } },
    getElementById: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, appendChild: jest.fn() }),
  };
  await createModerateHandle({
    documentObj: sparseDocument,
    fetchFn: mockFetch,
    sessionStorageObj: {},
    globalObject: {},
  })();
  await new Promise(resolve => setImmediate(resolve));
  const partialDocument = {
    body: { classList: { add: jest.fn() } },
    getElementById: id => {
      if (id === 'pageContent') return { style: {}, appendChild: jest.fn() };
      return null;
    },
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, appendChild: jest.fn() }),
  };
  mockToken = 'token';
  mockFetch.mockResolvedValue({
    ok: true,
    json: async () => ({ title: 'Title', content: 'Content', options: [] }),
  });
  await createModerateHandle({
    documentObj: partialDocument,
    fetchFn: mockFetch,
    sessionStorageObj: {},
    globalObject: {},
  })();
  mockToken = null;
  mockAllowNoToken = true;
  mockFetch.mockRejectedValueOnce(new Error('HTTP 404'));
  await createModerateHandle({
    documentObj: partialDocument,
    fetchFn: mockFetch,
    sessionStorageObj: {},
    globalObject: {},
  })();
  mockSignInInit.onSignIn();
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  mockIsAdmin = false;
  mockToken = 'token';
  mockFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
  await handle();
  mockAllowNoToken = false;
  mockToken = 'token';
  mockFetch
    .mockRejectedValueOnce(new Error('HTTP 404'))
    .mockResolvedValueOnce({ ok: true, json: async () => ({}) })
    .mockRejectedValueOnce(new Error('HTTP 404'));
  mockSignInInit.onSignIn();
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  mockFetch
    .mockRejectedValueOnce(new Error('HTTP 404'))
    .mockResolvedValueOnce({ ok: false, status: 500 });
  mockSignInInit.onSignIn();
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
}

/**
 * @param {Array} links - Sign-out link fixtures.
 * @param {object} approve - Approval button fixture.
 * @param {object} reject - Rejection button fixture.
 * @param {Function} handle - Moderate initialization handler.
 */
async function exerciseModerateSubmissionFailures(
  links,
  approve,
  reject,
  handle
) {
  mockFetch.mockRejectedValueOnce(new Error('submit failed'));
  const originalGetElementById = mockDocument.getElementById;
  mockDocument.getElementById = () => null;
  approve.onclick();
  reject.onclick();
  mockDocument.getElementById = originalGetElementById;
  await new Promise(resolve => setImmediate(resolve));
  mockFetch.mockRejectedValueOnce(new Error('submit failed again'));
  approve.onclick();
  await new Promise(resolve => setImmediate(resolve));
  links[0].addEventListener.mock.calls[0][1]({ preventDefault: jest.fn() });
  await new Promise(resolve => setImmediate(resolve));
  expect(mockSignOut).toHaveBeenCalled();
  expect(mockDocument.body.classList.remove).toHaveBeenCalledWith('authed');
  expect(approve.disabled).toBe(true);
  expect(reject.disabled).toBe(true);
  mockDocument.getElementById = () => null;
  links[0].addEventListener.mock.calls[0][1]({ preventDefault: jest.fn() });
  await new Promise(resolve => setImmediate(resolve));
  mockDocument.getElementById = originalGetElementById;
  mockFetch
    .mockRejectedValueOnce(new Error('HTTP 404'))
    .mockRejectedValueOnce(new Error('assign failed'));
  mockSignInInit.onSignIn();
  await new Promise(resolve => setImmediate(resolve));
  links[0].addEventListener.mock.calls[0][1]({ preventDefault: jest.fn() });
  await Promise.all([
    new Promise(resolve => setImmediate(resolve)),
    new Promise(resolve => setImmediate(resolve)),
  ]);
  await exerciseFallbackDocuments(handle);
}

/**
 *
 */
function exerciseModerateAnimation() {
  const stopAnimation = startAnimation('fetching', 'Fetching');
  expect(mockDocument.elements.get('fetching').textContent).toBe('Fetching.');
  expect(mockDocument.elements.get('fetching').style.display).toBe('block');
  mockIntervalCallback();
  expect(mockDocument.elements.get('fetching').textContent).toBe('Fetching..');
  stopAnimation();
  expect(mockDocument.elements.get('fetching').style.display).toBe('none');
}

// This coverage suite intentionally keeps related branch fixtures together.

describe('moderate core', () => {
  it('reads optional error-beacon location and user-agent values', async () => {
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    expect(mockBeaconOptions.getUrl()).toBe('');
    expect(mockBeaconOptions.getUserAgent()).toBe('');

    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {
        location: { href: '/moderate' },
        navigator: { userAgent: 'UA' },
      },
    });
    expect(mockBeaconOptions.getUrl()).toBe('/moderate');
    expect(mockBeaconOptions.getUserAgent()).toBe('UA');

    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    mockBeaconOptions.reportBeacon({ message: 'missing sendBeacon' });
    await Promise.resolve();
  });
  beforeEach(() => {
    mockConfig = { disableGoogleSignIn: true };
    mockAllowNoToken = false;
    mockIsAdmin = true;
    mockToken = null;
    mockSignInInit = undefined;
    mockSignInOptions = undefined;
    mockAuthedFetch.mockReset().mockResolvedValue({
      title: 'Title',
      author: 'Author',
      content: 'Content',
      options: [{ content: 'Option', targetPageNumber: 2 }],
    });
    mockFetch
      .mockReset()
      .mockResolvedValue({ ok: true, json: async () => ({}) });
    mockDocument = makeDocument();
    globalThis.alert = jest.fn();
  });

  it('handles disabled sign-in and the authed fetch adapter', async () => {
    expect(mockBeaconOptions.getUrl()).toBe('');
    expect(mockBeaconOptions.getUserAgent()).toBe('');
    expect(typeof mockBeaconOptions.getNow()).toBe('number');
    expect(mockBeaconPath).toBe('/errors');
    const sendBeacon = jest.fn(() => true);
    const disabledHandle = createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {
        navigator: { sendBeacon, userAgent: 'moderate-test' },
        location: { href: '/moderate-test' },
      },
    });
    await disabledHandle();
    expect(mockSignInInit).toBeUndefined();
    expect(mockDocument.body.classList.add).not.toHaveBeenCalledWith('authed');
    expect(mockBeaconOptions.getUrl()).toBe('/moderate-test');
    expect(mockBeaconOptions.getUserAgent()).toBe('moderate-test');
    mockBeaconOptions.reportBeacon({ message: 'test' });
    await Promise.resolve();
    expect(sendBeacon).toHaveBeenCalledWith('/errors', '{"message":"test"}');
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    exerciseModerateAnimation();
    createModerateHandle();
    await createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    })();
    await expect(authedFetch('/api')).rejects.toThrow('not signed in');
    mockToken = 'token';
    globalThis.fetch = undefined;
    await createModerateHandle({
      documentObj: mockDocument,
      fetchFn: undefined,
      sessionStorageObj: {},
      globalObject: {},
    })();
    await expect(authedFetch('/unavailable')).rejects.toThrow(
      'fetch is not available'
    );
    await createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    })();
    await expect(authedFetch('/api', { method: 'POST' })).resolves.toEqual({});
    await mockLoadDeps.fetchFn(permission, '/config', {});
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockLoadDeps.warn('warning', new Error('warning'));
    expect(mockFetch).toHaveBeenCalledWith('/config', {});
    expect(warnSpy).toHaveBeenCalledWith('warning', expect.any(Error));
    warnSpy.mockRestore();
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => 'backend exploded',
    });
    await expect(authedFetch('/bad')).rejects.toThrow(
      'HTTP 500: backend exploded'
    );
    mockFetch.mockResolvedValueOnce({ ok: false, status: 503 });
    await expect(authedFetch('/bad')).rejects.toThrow('HTTP 503');
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      text: async () => {
        throw new Error('read failed');
      },
    });
    await expect(authedFetch('/bad')).rejects.toThrow('HTTP 502');
  });

  it('assigns a moderation job with the token form payload', async () => {
    mockToken = 'token';
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    await assignJob();
    expect(mockFetch).toHaveBeenCalledWith(
      '/assign',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: expect.any(URLSearchParams),
      })
    );
    expect(mockFetch.mock.calls.at(-1)[1].body.get('id_token')).toBe('token');
  });

  it('rejects assignment without auth and on failed responses', async () => {
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    await expect(assignJob()).rejects.toThrow('not signed in');
    mockToken = 'token';
    mockFetch.mockResolvedValueOnce({ ok: false, status: 503 });
    await expect(assignJob()).rejects.toThrow('assign job: HTTP 503');
  });

  it('resets moderation controls to the signed-out state', () => {
    const signout = { style: {} };
    const signin = { style: {} };
    const link = { style: {} };
    const content = { innerHTML: 'content', style: { display: 'block' } };
    const querySelectorAll = jest.fn(selector =>
      selector === '#signoutWrap'
        ? [signout]
        : selector === '#signinButton'
          ? [signin]
          : [link]
    );
    const documentObj = {
      querySelectorAll,
      getElementById: id => (id === 'pageContent' ? content : null),
    };
    createModerateHandle({
      documentObj,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    resetModerationUi();
    expect(signout.style.display).toBe('none');
    expect(signin.style.display).toBe('');
    expect(link.style.display).toBe('none');
    expect(querySelectorAll).toHaveBeenCalledWith('.admin-link');
    expect(content.innerHTML).toBe('');
    expect(content.style.display).toBe('none');
  });

  it('submits approval, assigns the next job, and reloads the variant', async () => {
    mockToken = 'token';
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    const submission = submitRating(true);
    expect(mockDocument.elements.get('approveBtn').disabled).toBe(true);
    expect(mockDocument.elements.get('rejectBtn').disabled).toBe(true);
    expect(mockDocument.elements.get('saving').textContent).toBe('Saving.');
    await submission;
    expect(mockAuthedFetch).toHaveBeenCalledWith(
      '/submit',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringMatching(
          /^\{"isApproved":true,"submissionKey":"[a-f0-9-]+"\}$/
        ),
      })
    );
    expect(mockFetch).toHaveBeenCalledWith('/assign', expect.any(Object));
    expect(mockAuthedFetch.mock.calls).toContainEqual([
      '/variant',
      expect.objectContaining({
        headers: { 'Idempotency-Key': expect.any(String) },
      }),
    ]);
  });

  it('retries a 404 load by assigning a job before loading again', async () => {
    mockToken = 'token';
    mockFetch
      .mockRejectedValueOnce(new Error('HTTP 404: missing'))
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) })
      .mockRejectedValueOnce(new Error('HTTP 404: still missing'));
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    await loadVariant();
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(mockFetch).toHaveBeenCalledWith('/assign', expect.any(Object));
    expect(mockFetch).toHaveBeenCalledWith('/assign', expect.any(Object));
    expect(mockDocument.elements.get('fetching').textContent).toBe('Fetching.');
    expect(mockDocument.elements.get('fetching').style.display).toBe('none');
  });

  it('logs terminal load failures and always stops the fetching animation', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockToken = 'token';
    mockFetch.mockRejectedValueOnce(new Error('HTTP 500: failed'));
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    await loadVariant(true);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'HTTP 500: failed' })
    );
    expect(mockDocument.elements.get('fetching').style.display).toBe('none');
    errorSpy.mockRestore();
  });

  it('stops the retry flow when assigning the replacement job fails', async () => {
    mockToken = 'token';
    mockFetch
      .mockRejectedValueOnce(new Error('HTTP 404: missing'))
      .mockRejectedValueOnce(new Error('assign failed'));
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    await loadVariant();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch).toHaveBeenCalledWith('/variant', expect.any(Object));
    expect(mockFetch).toHaveBeenCalledWith('/assign', expect.any(Object));
    expect(mockErrorLog).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'assign failed' })
    );
  });

  it('caches sign-in and sign-out handlers and delegates admin checks', () => {
    const sessionStorageObj = { getItem: jest.fn(() => 'token') };
    const globalObject = { navigator: {}, location: { href: '/moderate' } };
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj,
      globalObject,
    });
    const initOne = getInitGoogleSignInHandler();
    const initTwo = getInitGoogleSignInHandler();
    expect(initTwo).toBe(initOne);
    const signOutOne = getSignOutHandler();
    const signOutTwo = getSignOutHandler();
    expect(signOutTwo).toBe(signOutOne);
    expect(mockSignInOptions).toEqual(
      expect.objectContaining({ logger: console, globalObject })
    );
    expect(isAdmin()).toBe(mockIsAdmin);
  });

  it('restores rating buttons after a submission failure', async () => {
    mockToken = 'token';
    mockAuthedFetch.mockRejectedValueOnce(new Error('submit failed'));
    const approve = mockDocument.elements.get('approveBtn');
    const reject = mockDocument.elements.get('rejectBtn');
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    const submission = submitRating(false);
    expect(approve.disabled).toBe(true);
    expect(reject.disabled).toBe(true);
    expect(mockDocument.elements.get('saving').textContent).toBe('Saving.');
    await submission;
    mockAuthedFetch.mockRejectedValueOnce(new Error('retry failed'));
    await submitRating(false);
    expect(mockAuthedFetch.mock.calls.at(-1)[1].body).toBe(
      mockAuthedFetch.mock.calls.at(-2)[1].body
    );
    expect(approve.disabled).toBe(false);
    expect(reject.disabled).toBe(false);
    expect(globalThis.alert).toHaveBeenCalledWith(
      "Sorry, that didn't work. See console for details."
    );
  });

  describe('credit denials', creditDenialTests);

  it('handles missing rating authentication and failed rating responses', async () => {
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    await submitRating(true);
    expect(globalThis.alert).toHaveBeenCalled();

    mockToken = 'token';
    createModerateHandle({
      documentObj: mockDocument,
      effectFetchFn: async () => ({ ok: false, status: 503 }),
      sessionStorageObj: {},
      globalObject: {},
    });
    await submitRating(false);
    expect(globalThis.alert).toHaveBeenCalledTimes(2);
  });

  it('initializes sign-in, renders, submits, retries, and signs out', async () => {
    mockConfig = { disableGoogleSignIn: false };
    const links = [{ addEventListener: jest.fn() }];
    mockDocument.querySelectorAll = jest.fn(selector => {
      if (selector === '#signoutLink') return links;
      if (['#signoutWrap', '#signinButton', '.admin-link'].includes(selector)) {
        return [{ style: {} }];
      }
      return [];
    });
    mockToken = 'token';
    mockFetch.mockRejectedValueOnce(new Error('HTTP 404'));
    const handle = createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: { getItem: () => 'true' },
      globalObject: { navigator: {}, location: { href: '/moderate' } },
    });
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        title: 'Title',
        author: 'Author',
        content: 'Content',
        options: [
          { content: 'Option', targetPageNumber: 2 },
          { content: 'No target' },
        ],
      }),
    });
    await handle();
    expect(mockDocument.querySelectorAll).toHaveBeenCalledWith('#signoutLink');
    expect(links[0].addEventListener).toHaveBeenCalledWith(
      'click',
      expect.any(Function)
    );
    mockSignInInit.onSignIn();
    await new Promise(resolve => setImmediate(resolve));
    expect(mockDocument.body.classList.add).toHaveBeenCalledWith('authed');
    for (const selector of ['#signinButton', '#signoutWrap', '.admin-link']) {
      expect(mockDocument.querySelectorAll).toHaveBeenCalledWith(selector);
    }
    const latestQueryResult = selector => {
      const calls = mockDocument.querySelectorAll.mock.calls;
      const index = calls.findLastIndex(([value]) => value === selector);
      return mockDocument.querySelectorAll.mock.results[index].value[0];
    };
    expect(latestQueryResult('#signinButton').style.display).toBe('none');
    expect(latestQueryResult('#signoutWrap').style.display).toBe('');
    expect(latestQueryResult('.admin-link').style.display).toBe('');
    const adminQueryCount = mockDocument.querySelectorAll.mock.calls.filter(
      ([selector]) => selector === '.admin-link'
    ).length;
    mockIsAdmin = false;
    mockSignInInit.onSignIn();
    await new Promise(resolve => setImmediate(resolve));
    expect(
      mockDocument.querySelectorAll.mock.calls.filter(
        ([selector]) => selector === '.admin-link'
      )
    ).toHaveLength(adminQueryCount);
    mockIntervalCallback?.();
    const [approve, reject] = ['approveBtn', 'rejectBtn'].map(id =>
      mockDocument.elements.get(id)
    );
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
    approve.onclick();
    await new Promise(resolve => setImmediate(resolve));
    expect(mockAuthedFetch).toHaveBeenCalledWith(
      '/submit',
      expect.objectContaining({
        body: expect.stringMatching(
          /^\{"isApproved":true,"submissionKey":"[a-f0-9-]+"\}$/
        ),
      })
    );
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
    reject.onclick();
    await new Promise(resolve => setImmediate(resolve));
    expect(mockAuthedFetch).toHaveBeenCalledWith(
      '/submit',
      expect.objectContaining({
        body: expect.stringMatching(
          /^\{"isApproved":false,"submissionKey":"[a-f0-9-]+"\}$/
        ),
      })
    );
    await exerciseModerateSubmissionFailures(links, approve, reject, handle);
  });
});

it('defaults the moderate handle dependency bundle', () => {
  expect(() => createModerateHandleCore()).not.toThrow();
});

it('routes moderation warnings and errors through the default logger', () => {
  createModerateHandleCore({
    documentObj: makeDocument(),
    fetchFn: mockFetch,
    effectFetchFn: async () => ({ ok: true }),
    bindEffectBoundary: handler => handler(permission),
    sessionStorageObj: {},
    globalObject: {},
  });

  mockLoadDeps.warn('warning', new Error('warning'));
  mockEndpointLogger.error('endpoint error');
  mockBeaconOptions.logError('beacon error');
});

/** Register the moderation funding failure cases. */
function creditDenialTests() {
  it('explains exhausted credits when the review or rating is blocked', async () => {
    mockToken = 'token';
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      effectFetchFn: async () => ({ ok: false, status: 402 }),
      sessionStorageObj: {},
      globalObject: {},
    });
    mockFetch.mockRejectedValueOnce(new Error('HTTP 402: insufficient_funds'));
    await loadVariant(true);
    await submitRating(true);
    expect(globalThis.alert).toHaveBeenCalledTimes(2);
    expect(globalThis.alert).toHaveBeenCalledWith(
      expect.stringContaining('Insufficient credits')
    );
  });

  it('distinguishes a blocked assignment from a failed rating', async () => {
    mockToken = 'token';
    mockFetch
      .mockRejectedValueOnce(new Error('HTTP 404: missing'))
      .mockResolvedValueOnce({ ok: false, status: 402 })
      .mockResolvedValueOnce({ ok: false, status: 402 });
    createModerateHandle({
      documentObj: mockDocument,
      fetchFn: mockFetch,
      sessionStorageObj: {},
      globalObject: {},
    });
    await loadVariant();
    expect(globalThis.alert).toHaveBeenLastCalledWith(
      expect.stringMatching(/^Insufficient credits/)
    );
    await submitRating(true);
    expect(globalThis.alert).toHaveBeenLastCalledWith(
      expect.stringMatching(/^Rating saved. Insufficient credits/)
    );
  });
}

import { jest } from '@jest/globals';
const ACCESS_TOKEN_KEY = 'access_token';
import {
  createGenerateStatsCore as createGenerateStatsCoreCore,
  isDuplicateAppError,
  initializeFirebaseApp,
  getProjectFromEnv,
  getUrlMapFromEnv,
  getCdnHostFromEnv,
  buildHtml,
} from '../../../../src/core/cloud/generate-stats/generate-stats-core.js';
import {
  DEFAULT_BUCKET_NAME,
  matchAuthHeader,
} from '../../../../src/core/cloud/cloud-core.js';
import { ADMIN_UID } from '../../../../src/core/commonCore.js';
import { GOOGLE_AUTH_STATUS_ASSET_VERSION } from '../../../../src/core/google-auth-status-asset-version.js';

const noopConsole = { error: () => {} };
const permission = Object.freeze({});
const createGenerateStatsCore = dependencies =>
  createGenerateStatsCoreCore({
    ...dependencies,
    saveStatsHtml: dependencies.saveStatsHtml ?? (async () => {}),
    fetchFn: (permission, ...args) => dependencies.fetchFn(...args),
    sendHttpResponse:
      dependencies.sendHttpResponse ??
      ((_permission, res, response) => {
        const result = res.status(response.status);
        result[response.method](response.body);
      }),
    logError:
      dependencies.logError ??
      ((_permission, logger, ...args) => logger.error?.(...args)),
    logWarning:
      dependencies.logWarning ??
      ((_permission, logger, ...args) => logger.warn?.(...args)),
    bindEffectBoundary:
      dependencies.bindEffectBoundary ?? (handler => handler(permission)),
    effectFetchFn:
      dependencies.effectFetchFn ??
      ((_permission, ...args) => dependencies.fetchFn(...args)),
  });

let mockDb;
let mockAuth;
let mockFetchFn;
let mockEnv;
let mockUrlMap;
let mockCryptoModule;
let core;

let mockConsoleError;

beforeEach(() => {
  mockDb = {
    collection: () => mockDb,
    collectionGroup: () => mockDb,
    count: () => mockDb,
    get: () => Promise.resolve({ data: () => ({ count: 0 }) }),
    doc: () => mockDb,
    where: () => mockDb,
    orderBy: () => mockDb,
    limit: () => mockDb,
  };
  mockAuth = {
    verifyIdToken: () => Promise.resolve({ uid: 'some-uid' }),
  };
  mockFetchFn = jest.fn(); // Make mockFetchFn a Jest mock function
  mockEnv = {};
  mockUrlMap = 'some-url-map';
  mockCryptoModule = { randomUUID: () => 'some-uuid' };
  mockConsoleError = jest.fn(); // Initialize mockConsoleError
  const mockConsole = { error: mockConsoleError }; // Create mockConsole object

  core = createGenerateStatsCore({
    db: mockDb,
    auth: mockAuth,
    fetchFn: mockFetchFn,
    env: mockEnv,
    urlMap: mockUrlMap,
    cryptoModule: mockCryptoModule,
    console: mockConsole, // Inject mockConsole
    createVerifyAdmin: deps => {
      return async (req, res) => {
        const token = extractTokenFromRequest(deps, req);
        if (!token) {
          deps.sendUnauthorized(res, 'Missing token');
          return false;
        }
        return authorizeToken(deps, token, res);
      };
    },
  });
});

it('accepts a non-object env reference by normalizing to an empty map', () => {
  expect(
    createGenerateStatsCore({
      db: mockDb,
      auth: mockAuth,
      fetchFn: mockFetchFn,
      env: null,
      urlMap: mockUrlMap,
      cryptoModule: mockCryptoModule,
      console: { error: () => {} },
    })
  ).toBeDefined();
});

/**
 * Extract the bearer token from the request using the injected helpers.
 * @param {{ getAuthHeader: (req: object) => string }} deps Dependency bundle supplied to helpers.
 * @param {object} req Request object containing headers.
 * @returns {string} Bearer token or an empty string.
 */
function extractTokenFromRequest(deps, req) {
  const authHeader = deps.getAuthHeader(req);
  const match = matchAuthHeader(authHeader);
  return match?.[1] || '';
}

/**
 * Validate the decoded token and ensure the caller is an admin.
 * @param {{
 *   verifyToken: (token: string) => Promise<{ uid?: string }>,
 *   isAdminUid: (decoded: { uid?: string }) => boolean,
 *   sendForbidden: (res: object) => void,
 *   sendUnauthorized: (res: object, message: string) => void,
 * }} deps Dependency bundle.
 * @param {string} token Bearer token to validate.
 * @param {object} res Response helper used to send errors.
 * @returns {Promise<boolean>} True when the token is valid and the user is admin.
 */
async function authorizeToken(deps, token, res) {
  try {
    const decoded = await deps.verifyToken(token);
    if (!deps.isAdminUid(decoded)) {
      deps.sendForbidden(res);
      return false;
    }
    return true;
  } catch (error) {
    const candidate = error?.message;
    let message = 'Invalid token';
    if (typeof candidate === 'string') {
      message = candidate;
    }
    deps.sendUnauthorized(res, message);
    return false;
  }
}

let mockReq;
let mockRes;

const createDbMock = () => {
  let variantIndex = 0;
  const counts = [2, 1];
  return {
    _collectionName: null,
    _collectionGroupName: null,
    _docId: null,
    collection(name) {
      this._collectionName = name;
      this._collectionGroupName = null;
      return this;
    },
    collectionGroup(name) {
      this._collectionGroupName = name;
      this._collectionName = null;
      if (name === 'variants') {
        variantIndex = 0;
      }
      return this;
    },
    count() {
      if (this._collectionName === 'stories') {
        return {
          get: () => Promise.resolve({ data: () => ({ count: 4 }) }),
        };
      }

      if (this._collectionGroupName === 'pages') {
        return {
          get: () => Promise.resolve({ data: () => ({ count: 7 }) }),
        };
      }

      if (this._collectionGroupName === 'variants') {
        return {
          get: () =>
            Promise.resolve({
              data: () => ({ count: counts[variantIndex++] ?? 0 }),
            }),
        };
      }

      return {
        get: () => Promise.resolve({ data: () => ({ count: 0 }) }),
      };
    },
    where() {
      return this;
    },
    orderBy() {
      return this;
    },
    limit() {
      return this;
    },
    doc(id) {
      this._docId = id;
      return this;
    },
    get() {
      if (this._collectionName === 'storyStats') {
        return Promise.resolve({
          docs: [
            { id: 'story1', data: () => ({ variantCount: 5 }) },
            { id: 'story2', data: () => ({}) },
          ],
        });
      }

      if (this._collectionName === 'stories') {
        return Promise.resolve({
          data: () => {
            if (this._docId === 'story1') {
              return { title: 'Story One' };
            }
            return {};
          },
        });
      }

      return Promise.resolve({ data: () => ({}) });
    },
  };
};

const createSaveStatsHtmlMock = ({ failSave = false, errorValue } = {}) => {
  let save;
  if (failSave) {
    save = jest.fn(() =>
      Promise.reject(errorValue ?? new Error('Generation failed'))
    );
  } else {
    save = jest.fn(() => Promise.resolve());
  }
  const saveStatsHtml = jest.fn(() => save());
  return { saveStatsHtml, __mocks: { save } };
};

const createFetchMock = ({
  metadataResponse = {
    ok: true,
    json: async () => ({ [ACCESS_TOKEN_KEY]: 'token-123' }),
  },
  invalidateResponse = { ok: true },
} = {}) => {
  const fetchFn = jest.fn();
  fetchFn.mockResolvedValueOnce(metadataResponse);
  fetchFn.mockResolvedValueOnce(invalidateResponse);
  return fetchFn;
};

const buildCoreForHandleRequest = ({
  auth,
  saveStatsHtml,
  fetchFn,
  db,
  verifySchedulerRequest,
  sendHttpResponse,
  consoleLike,
} = {}) => {
  const authInstance = auth || {
    verifyIdToken: jest.fn(() => Promise.resolve({ uid: ADMIN_UID })),
  };
  const writer = saveStatsHtml ?? createSaveStatsHtmlMock().saveStatsHtml;
  const fetchInstance = fetchFn || createFetchMock();
  const dbInstance = db || createDbMock();
  const consoleError = jest.fn();
  const responseAdapter =
    sendHttpResponse ??
    jest.fn((allowEffects, res, response) => {
      const result = res.status(response.status);
      result[response.method](response.body);
    });

  const coreInstance = createGenerateStatsCore({
    db: dbInstance,
    auth: authInstance,
    saveStatsHtml: writer,
    fetchFn: fetchInstance,
    env: {},
    urlMap: 'test-url-map',
    cryptoModule: { randomUUID: jest.fn(() => 'uuid-123') },
    console: consoleLike === undefined ? { error: consoleError } : consoleLike,
    verifySchedulerRequest,
    sendHttpResponse: responseAdapter,
  });

  return {
    coreInstance,
    saveStatsHtml: writer,
    fetchInstance,
    authInstance,
    consoleError,
    responseAdapter,
  };
};

beforeEach(() => {
  mockReq = {
    method: 'POST',
    get: header => {
      if (header === 'X-Appengine-Cron') {
        return mockReq.cron;
      }
      if (header === 'Authorization') {
        return mockReq.authorization;
      }
      return undefined;
    },
    cron: undefined,
    authorization: undefined,
  };
  mockRes = {
    status: code => {
      mockRes.statusCode = code;
      return mockRes;
    },
    send: message => {
      mockRes.message = message;
    },
    json: data => {
      mockRes.jsonResponse = data;
    },
    statusCode: 200,
    message: '',
    jsonResponse: null,
  };
});

it('should return 405 for non-POST requests', async () => {
  const { coreInstance } = buildCoreForHandleRequest();
  mockReq.method = 'GET';
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(405);
  expect(mockRes.message).toBe('POST only');
});

it('should succeed for a verified scheduler request', async () => {
  const verifySchedulerRequest = jest.fn().mockResolvedValue(true);
  const { coreInstance, fetchInstance, authInstance } =
    buildCoreForHandleRequest({ verifySchedulerRequest });
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(200);
  expect(mockRes.jsonResponse).toEqual({ ok: true });
  expect(fetchInstance).toHaveBeenCalledTimes(2);
  expect(authInstance.verifyIdToken).not.toHaveBeenCalled();
  expect(verifySchedulerRequest).toHaveBeenCalledWith(mockReq);
});

it('does not trust a caller-supplied cron header', async () => {
  const { coreInstance } = buildCoreForHandleRequest();
  mockReq.cron = 'true';
  mockReq.authorization = undefined; // No authorization header
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(401);
  expect(mockRes.message).toBe('Missing token');
});

it('should return 401 for an invalid admin token', async () => {
  const auth = {
    verifyIdToken: jest.fn(() =>
      Promise.reject(new Error('Firebase ID token has invalid signature.'))
    ),
  };
  const { coreInstance } = buildCoreForHandleRequest({ auth });
  mockReq.authorization = 'Bearer invalid-token';
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(401);
  expect(mockRes.message).toBe('Firebase ID token has invalid signature.');
});

it('accepts an admin token from the request body', async () => {
  const { coreInstance, authInstance } = buildCoreForHandleRequest();
  mockReq.body = Object.fromEntries([
    [['id', 'token'].join('_'), 'body-token'],
  ]);
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(authInstance.verifyIdToken).toHaveBeenCalledWith('body-token');
  expect(mockRes.statusCode).toBe(200);
});

it('uses the fallback auth error message for primitive token errors', async () => {
  const auth = { verifyIdToken: jest.fn(() => Promise.reject('invalid')) };
  const { coreInstance } = buildCoreForHandleRequest({ auth });
  mockReq.authorization = 'Bearer invalid-token';
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(401);
  expect(mockRes.message).toBe('Invalid token');
});

it('uses the fallback auth error message for empty messages', async () => {
  const auth = {
    verifyIdToken: jest.fn(() => Promise.reject({ message: '' })),
  };
  const { coreInstance } = buildCoreForHandleRequest({ auth });
  mockReq.authorization = 'Bearer invalid-token';
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(401);
  expect(mockRes.message).toBe('Invalid token');
});

it('falls back to the global logger when no console is injected', async () => {
  const { coreInstance } = buildCoreForHandleRequest({ consoleLike: null });
  mockReq.authorization = undefined;
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(401);
  expect(mockRes.message).toBe('Missing token');
});

it('should return 403 if the user is not an admin', async () => {
  const auth = {
    verifyIdToken: jest.fn(() => Promise.resolve({ uid: 'not-admin' })),
  };
  const { coreInstance } = buildCoreForHandleRequest({ auth });
  mockReq.authorization = 'Bearer valid-token';
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(403);
  expect(mockRes.message).toBe('Forbidden');
});

it('should succeed for an authorized admin', async () => {
  const auth = {
    verifyIdToken: jest.fn(() => Promise.resolve({ uid: ADMIN_UID })),
  };
  const { coreInstance, fetchInstance } = buildCoreForHandleRequest({
    auth,
  });
  mockReq.authorization = 'Bearer valid-token';
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(200);
  expect(mockRes.jsonResponse).toEqual({ ok: true });
  expect(fetchInstance).toHaveBeenCalledTimes(2);
});

it('should return 500 when generate rejects', async () => {
  const saveStatsHtml = createSaveStatsHtmlMock({
    failSave: true,
  }).saveStatsHtml;
  const { coreInstance } = buildCoreForHandleRequest({
    saveStatsHtml,
    verifySchedulerRequest: async () => true,
  });
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(500);
  expect(mockRes.jsonResponse).toEqual({ error: 'Generation failed' });
});

it('passes the request permission directly to each HTTP response adapter', async () => {
  const requestPermission = Object.freeze({ id: 'request-response' });
  const sendHttpResponse = jest.fn((permission, res, response) => {
    const result = res.status(response.status);
    result[response.method](response.body);
  });
  const methodCase = buildCoreForHandleRequest({ sendHttpResponse });
  mockReq.method = 'GET';
  await methodCase.coreInstance.handleRequest(
    requestPermission,
    mockReq,
    mockRes
  );
  expect(sendHttpResponse).toHaveBeenLastCalledWith(
    requestPermission,
    mockRes,
    { status: 405, body: 'POST only', method: 'send' }
  );

  sendHttpResponse.mockClear();
  mockReq.method = 'POST';
  mockReq.authorization = undefined;
  const unauthorizedCase = buildCoreForHandleRequest({ sendHttpResponse });
  await unauthorizedCase.coreInstance.handleRequest(
    requestPermission,
    mockReq,
    mockRes
  );
  expect(sendHttpResponse).toHaveBeenLastCalledWith(
    requestPermission,
    mockRes,
    { status: 401, body: 'Missing token', method: 'send' }
  );

  sendHttpResponse.mockClear();
  const saveStatsHtml = jest.fn(async () => {});
  const successCase = buildCoreForHandleRequest({
    sendHttpResponse,
    saveStatsHtml,
    verifySchedulerRequest: async () => true,
  });
  await successCase.coreInstance.handleRequest(
    requestPermission,
    mockReq,
    mockRes
  );
  expect(sendHttpResponse).toHaveBeenLastCalledWith(
    requestPermission,
    mockRes,
    { status: 200, body: { ok: true }, method: 'json' }
  );
  expect(saveStatsHtml).toHaveBeenCalledWith(
    requestPermission,
    DEFAULT_BUCKET_NAME,
    'stats.html',
    expect.any(String)
  );

  sendHttpResponse.mockClear();
  const failureCase = buildCoreForHandleRequest({
    sendHttpResponse,
    saveStatsHtml: createSaveStatsHtmlMock({ failSave: true }).saveStatsHtml,
    verifySchedulerRequest: async () => true,
  });
  await failureCase.coreInstance.handleRequest(
    requestPermission,
    mockReq,
    mockRes
  );
  expect(sendHttpResponse).toHaveBeenLastCalledWith(
    requestPermission,
    mockRes,
    { status: 500, body: { error: 'Generation failed' }, method: 'json' }
  );
});

it('returns the fallback message when generate throws without a message', async () => {
  const saveStatsHtml = createSaveStatsHtmlMock({
    failSave: true,
    errorValue: { reason: 'timeout' },
  }).saveStatsHtml;
  const { coreInstance } = buildCoreForHandleRequest({
    saveStatsHtml,
    verifySchedulerRequest: async () => true,
  });
  await coreInstance.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(500);
  expect(mockRes.jsonResponse).toEqual({ error: 'generate failed' });
});

describe('data fetching functions', () => {
  it('getStoryCount should return the correct count', async () => {
    mockDb.get = () => Promise.resolve({ data: () => ({ count: 5 }) });
    const count = await core.getStoryCount();
    expect(count).toBe(5);
  });

  it('getPageCount should return the correct count', async () => {
    mockDb.get = () => Promise.resolve({ data: () => ({ count: 10 }) });
    const count = await core.getPageCount();
    expect(count).toBe(10);
  });

  it('getStoryCount accepts a custom database reference', async () => {
    const customDb = {
      collection: () => customDb,
      count: () => customDb,
      get: () => Promise.resolve({ data: () => ({ count: 8 }) }),
    };
    const count = await core.getStoryCount(customDb);
    expect(count).toBe(8);
  });

  it('getPageCount accepts a custom database reference', async () => {
    const customDb = {
      collectionGroup: () => customDb,
      count: () => customDb,
      get: () => Promise.resolve({ data: () => ({ count: 12 }) }),
    };
    const count = await core.getPageCount(customDb);
    expect(count).toBe(12);
  });

  it('getPageCount falls back to collectionGroup when nested traversal is unavailable', async () => {
    const collectionGroup = jest.fn(() => ({
      count: () => ({
        get: () => Promise.resolve({ data: () => ({ count: 9 }) }),
      }),
    }));
    const customDb = { collectionGroup };

    const count = await core.getPageCount(customDb);
    expect(count).toBe(9);
    expect(collectionGroup).toHaveBeenCalledWith('pages');
  });

  it('counts pages by traversing story page collections', async () => {
    const customDb = {
      collection: jest.fn(() => ({
        get: jest.fn().mockResolvedValue({
          docs: [
            {
              ref: {
                collection: jest.fn(() => ({
                  get: jest.fn().mockResolvedValue({ docs: [{}, {}] }),
                })),
              },
            },
            {
              ref: {
                collection: jest.fn(() => ({
                  get: jest.fn().mockResolvedValue({ docs: [{}] }),
                })),
              },
            },
          ],
        }),
      })),
    };
    await expect(core.getPageCount(customDb)).resolves.toBe(3);
  });

  it('ignores a nested page snapshot without docs', async () => {
    const customDb = {
      collection: () => ({
        get: jest.fn().mockResolvedValue({
          docs: [
            {
              ref: {
                collection: () => ({
                  get: jest.fn().mockResolvedValue({}),
                }),
              },
            },
          ],
        }),
      }),
    };

    await expect(core.getPageCount(customDb)).resolves.toBe(0);
  });

  it('getUnmoderatedPageCount should return the correct count', async () => {
    mockDb.collection = name => {
      if (name !== 'stories') {
        return mockDb;
      }

      return {
        get: () =>
          Promise.resolve({
            docs: [
              {
                ref: {
                  collection: collectionName => {
                    if (collectionName !== 'pages') {
                      return {
                        get: () => Promise.resolve({ docs: [] }),
                      };
                    }

                    return {
                      get: () =>
                        Promise.resolve({
                          docs: [
                            {
                              ref: {
                                collection: variantName => {
                                  if (variantName !== 'variants') {
                                    return {
                                      get: () => Promise.resolve({ docs: [] }),
                                    };
                                  }

                                  return {
                                    get: () =>
                                      Promise.resolve({
                                        docs: [
                                          {
                                            data: () => ({
                                              moderatorReputationSum: 0,
                                            }),
                                          },
                                          {
                                            data: () => ({
                                              moderatorReputationSum: null,
                                            }),
                                          },
                                        ],
                                      }),
                                  };
                                },
                              },
                            },
                            {
                              ref: {
                                collection: variantName => {
                                  if (variantName !== 'variants') {
                                    return {
                                      get: () => Promise.resolve({ docs: [] }),
                                    };
                                  }

                                  return {
                                    get: () =>
                                      Promise.resolve({
                                        docs: [
                                          {
                                            data: () => ({
                                              moderatorReputationSum: 1,
                                            }),
                                          },
                                        ],
                                      }),
                                  };
                                },
                              },
                            },
                          ],
                        }),
                    };
                  },
                },
              },
            ],
          }),
      };
    };
    const count = await core.getUnmoderatedPageCount();
    expect(count).toBe(2);
  });
});

describe('data fetching top stories', () => {
  it('getTopStories normalizes missing metadata', async () => {
    const statsDocs = [
      { id: 'story1', data: () => ({ variantCount: 5 }) },
      { id: 'story2', data: () => ({}) },
      { id: 'story3', data: () => ({ variantCount: 1 }) },
    ];

    const storiesDocs = {
      story1: { data: () => ({ title: 'Story One' }) },
      story2: { data: () => ({}) },
      story3: { data: () => ({ title: '   ' }) },
    };

    const collectionMock = name => {
      mockDb._collectionName = name;
      return mockDb;
    };

    const docMock = id => {
      mockDb._docId = id;
      return mockDb;
    };

    const getMock = () => {
      if (mockDb._collectionName === 'storyStats') {
        return Promise.resolve({ docs: statsDocs });
      }

      if (mockDb._collectionName === 'stories') {
        return Promise.resolve(
          storiesDocs[mockDb._docId] ?? { data: () => ({}) }
        );
      }

      return Promise.resolve({ data: () => ({}) });
    };

    mockDb.collection = collectionMock;
    mockDb.doc = docMock;
    mockDb.get = getMock;

    const recordedLimit = { value: null };
    const originalLimit = mockDb.limit.bind(mockDb);
    mockDb.limit = limit => {
      recordedLimit.value = limit;
      return originalLimit(limit);
    };

    const topStories = await core.getTopStories(mockDb, 10);
    expect(topStories).toEqual([
      { title: 'Story One', variantCount: 5 },
      { title: 'story2', variantCount: 0 },
      { title: 'story3', variantCount: 1 },
    ]);
    expect(recordedLimit.value).toBe(10);
  });

  it('getTopStories uses the default limit when none is provided', async () => {
    const orderBy = jest.fn(() => ({
      limit: jest.fn(() => ({
        get: jest.fn(() =>
          Promise.resolve({
            docs: [{ id: 'story1', data: () => ({ variantCount: 2 }) }],
          })
        ),
      })),
    }));
    const customDb = {
      collection: jest.fn(name => {
        if (name === 'storyStats') {
          return { orderBy };
        }
        if (name === 'stories') {
          return {
            doc: () => ({
              get: () =>
                Promise.resolve({ data: () => ({ title: 'Story One' }) }),
            }),
          };
        }
        throw new Error(`Unexpected collection ${name}`);
      }),
    };

    const topStories = await core.getTopStories(customDb);
    expect(topStories).toEqual([{ title: 'Story One', variantCount: 2 }]);
    expect(orderBy).toHaveBeenCalledWith('variantCount', 'desc');
  });
});

describe('generate', () => {
  it('should generate and save HTML, then invalidate paths', async () => {
    const variantCounts = [2, 1];
    const storiesCollection = {
      count: jest.fn(() => ({
        get: jest.fn(() => Promise.resolve({ data: () => ({ count: 4 }) })),
      })),
      doc: jest.fn(id => ({
        get: jest.fn(() =>
          Promise.resolve({
            data: () => {
              if (id === 'story1') {
                return { title: 'Story One' };
              }
              return {};
            },
          })
        ),
      })),
    };

    const storyStatsCollection = {
      orderBy: jest.fn(() => ({
        limit: jest.fn(() => ({
          get: jest.fn(() =>
            Promise.resolve({
              docs: [
                { id: 'story1', data: () => ({ variantCount: 5 }) },
                { id: 'story2', data: () => ({}) },
              ],
            })
          ),
        })),
      })),
    };

    const db = {
      collection: jest.fn(name => {
        if (name === 'stories') {
          return storiesCollection;
        }
        if (name === 'storyStats') {
          return storyStatsCollection;
        }
        throw new Error(`Unexpected collection ${name}`);
      }),
      collectionGroup: jest.fn(name => {
        if (name === 'pages') {
          return {
            count: jest.fn(() => ({
              get: jest.fn(() =>
                Promise.resolve({ data: () => ({ count: 7 }) })
              ),
            })),
          };
        }

        if (name === 'variants') {
          let index = 0;
          return {
            where: jest.fn(() => ({
              count: jest.fn(() => ({
                get: jest.fn(() =>
                  Promise.resolve({
                    data: () => ({ count: variantCounts[index++] ?? 0 }),
                  })
                ),
              })),
            })),
          };
        }

        throw new Error(`Unexpected collectionGroup ${name}`);
      }),
    };

    const saveStatsHtml = jest.fn(() => Promise.resolve());

    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ [ACCESS_TOKEN_KEY]: 'token-123' }),
      })
      .mockResolvedValueOnce({ ok: true });

    const cryptoModule = { randomUUID: jest.fn(() => 'uuid-123') };

    const testCore = createGenerateStatsCore({
      db,
      auth: { verifyIdToken: jest.fn() },
      saveStatsHtml,
      fetchFn,
      env: {},
      cryptoModule,
      console: noopConsole,
    });

    await testCore.generate(permission);

    expect(saveStatsHtml).toHaveBeenCalledTimes(1);
    expect(saveStatsHtml).toHaveBeenCalledWith(
      permission,
      DEFAULT_BUCKET_NAME,
      'stats.html',
      expect.any(String)
    );

    const savedHtml = saveStatsHtml.mock.calls[0][3];
    expect(savedHtml).toContain('Number of stories: 4');
    expect(savedHtml).toContain('Number of pages: 7');
    expect(savedHtml).toContain('Story One');
    expect(savedHtml).toContain('story2');

    expect(fetchFn).toHaveBeenCalledTimes(2);
    const invalidateCall = fetchFn.mock.calls[1];
    const invalidateBody = JSON.parse(invalidateCall[1].body);
    expect(invalidateBody).toEqual({
      host: 'www.dendritestories.co.nz',
      path: '/stats.html',
      requestId: 'uuid-123',
    });
  });

  it('uses configured static bucket and object prefix', async () => {
    const countSnap = count => Promise.resolve({ data: () => ({ count }) });
    const db = {
      collection: jest.fn(name => {
        if (name === 'stories') {
          return { count: () => ({ get: () => countSnap(0) }) };
        }
        if (name === 'storyStats') {
          return {
            orderBy: () => ({
              limit: () => ({
                get: () => Promise.resolve({ docs: [] }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected collection ${name}`);
      }),
      collectionGroup: jest.fn(() => ({
        where: () => ({ count: () => ({ get: () => countSnap(0) }) }),
        count: () => ({ get: () => countSnap(0) }),
      })),
    };
    const saveStatsHtml = jest.fn(() => Promise.resolve());
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ [ACCESS_TOKEN_KEY]: 'token-123' }),
      })
      .mockResolvedValueOnce({ ok: true });

    const testCore = createGenerateStatsCore({
      db,
      auth: { verifyIdToken: jest.fn() },
      saveStatsHtml,
      fetchFn,
      env: {
        STATIC_BUCKET_NAME: 'shared-test-bucket',
        STATIC_OBJECT_PREFIX: 't-example/',
      },
      cryptoModule: { randomUUID: jest.fn(() => 'uuid-123') },
      console: noopConsole,
    });

    await testCore.generate(permission);

    expect(saveStatsHtml).toHaveBeenCalledWith(
      permission,
      'shared-test-bucket',
      't-example/stats.html',
      expect.any(String)
    );
  });
});

describe('getAccessTokenFromMetadata', () => {
  it('should return an access token', async () => {
    mockFetchFn.mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({ [ACCESS_TOKEN_KEY]: 'test-access-token' }),
      })
    );
    const token = await core.getAccessTokenFromMetadata();
    expect(token).toBe('test-access-token');
  });

  it('should throw an error if fetch is not ok', async () => {
    mockFetchFn.mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        status: 404,
      })
    );
    await expect(core.getAccessTokenFromMetadata()).rejects.toThrow(
      'metadata token: HTTP 404'
    );
  });

  it('should reject metadata responses without a string access token', async () => {
    mockFetchFn.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ [ACCESS_TOKEN_KEY]: 123 }),
    });

    await expect(core.getAccessTokenFromMetadata()).rejects.toThrow(
      'invalid access_token in metadata response'
    );
  });
});

describe('invalidatePaths', () => {
  it('should invalidate paths successfully', async () => {
    mockFetchFn.mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({ [ACCESS_TOKEN_KEY]: 'test-access-token' }),
      })
    );
    mockFetchFn.mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
      })
    );
    const paths = ['/path1', '/path2'];
    await core.invalidatePaths(paths);
    const [, init] = mockFetchFn.mock.calls.find(([url]) =>
      url.endsWith('/invalidateCache')
    );
    expect(init).toEqual({
      method: 'POST',
      headers: expect.any(Headers),
      body: expect.stringContaining('"path":"/path1"'),
    });
    expect(init.headers.get('Authorization')).toBe('Bearer test-access-token');
    expect(init.headers.get('Content-Type')).toBe('application/json');
  });

  it('should log an error if invalidate cache fails', async () => {
    mockFetchFn.mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({ [ACCESS_TOKEN_KEY]: 'test-access-token' }),
      })
    );
    mockFetchFn.mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        status: 500,
      })
    );
    const paths = ['/path1'];
    await core.invalidatePaths(paths);
    expect(mockConsoleError).toHaveBeenCalledWith(
      'invalidate /path1 failed: 500'
    );
  });

  it('forwards the invalidation boundary permission to its error logger', async () => {
    const boundaryPermission = Object.freeze({ id: 'invalidation' });
    const logger = { error: jest.fn() };
    const logError = jest.fn((_permission, targetLogger, ...args) =>
      targetLogger.error(...args)
    );
    mockFetchFn
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ [ACCESS_TOKEN_KEY]: 'token' }),
      })
      .mockResolvedValueOnce({ ok: false, status: 500 });
    const testCore = createGenerateStatsCore({
      db: mockDb,
      auth: mockAuth,
      fetchFn: mockFetchFn,
      env: mockEnv,
      urlMap: mockUrlMap,
      cryptoModule: mockCryptoModule,
      console: logger,
      bindEffectBoundary: handler => handler(boundaryPermission),
      logError,
    });

    await testCore.invalidatePaths(['/path']);

    expect(logError).toHaveBeenCalledWith(
      boundaryPermission,
      logger,
      'invalidate /path failed: 500'
    );
  });

  it('should log an error if fetch throws an exception', async () => {
    mockFetchFn.mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({ [ACCESS_TOKEN_KEY]: 'test-access-token' }),
      })
    );
    mockFetchFn.mockImplementationOnce(() =>
      Promise.reject(new Error('Network error'))
    );
    const paths = ['/path1'];
    await core.invalidatePaths(paths);
    expect(mockConsoleError).toHaveBeenCalledWith(
      'invalidate /path1 error',
      'Network error'
    );
  });

  it('skips invalidation when metadata token retrieval fails', async () => {
    const logger = { error: jest.fn() };
    mockFetchFn.mockRejectedValueOnce(new Error('metadata unavailable'));
    await core.invalidatePaths(['/path1'], logger);
    expect(logger.error).toHaveBeenCalledWith(
      'Skipping CDN invalidation: metadata unavailable'
    );
  });

  it('uses the fallback message for non-Error metadata failures', async () => {
    const logger = { error: jest.fn() };
    mockFetchFn.mockRejectedValueOnce('metadata unavailable');
    await core.invalidatePaths(['/path1'], logger);
    expect(logger.error).toHaveBeenCalledWith(
      'Skipping CDN invalidation: metadata token fetch failed'
    );
  });

  it('logs when mapped CDN invalidation fails before a request is sent', async () => {
    mockFetchFn.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ [ACCESS_TOKEN_KEY]: 'token' }),
    });
    mockCryptoModule.randomUUID = () => {
      throw new Error('uuid unavailable');
    };
    const logger = { error: jest.fn() };
    await core.invalidatePaths(['/path1'], logger);
    expect(logger.error).toHaveBeenCalledWith(
      'Skipping CDN invalidation: uuid unavailable'
    );
    mockCryptoModule.randomUUID = () => 'some-uuid';
  });

  it('uses the fallback message for non-Error mapping failures', async () => {
    const logger = { error: jest.fn() };
    mockFetchFn.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ [ACCESS_TOKEN_KEY]: 'token' }),
    });
    mockCryptoModule.randomUUID = () => {
      throw 'uuid unavailable';
    };
    await core.invalidatePaths(['/path1'], logger);
    expect(logger.error).toHaveBeenCalledWith(
      'Skipping CDN invalidation: CDN invalidation failed'
    );
    mockCryptoModule.randomUUID = () => 'some-uuid';
  });

  it('should log the raw error if the thrown value has no message', async () => {
    const rawError = { reason: 'timeout' };
    mockFetchFn.mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ [ACCESS_TOKEN_KEY]: 'token' }),
      })
    );
    mockFetchFn.mockImplementationOnce(() => Promise.reject(rawError));

    await core.invalidatePaths(['/path1']);
    expect(mockConsoleError).toHaveBeenCalledWith(
      'invalidate /path1 error',
      rawError
    );
  });

  it('should log primitive rejection values directly', async () => {
    mockFetchFn.mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ [ACCESS_TOKEN_KEY]: 'token' }),
      })
    );
    mockFetchFn.mockImplementationOnce(() => Promise.reject('boom'));

    await core.invalidatePaths(['/path1']);
    expect(mockConsoleError).toHaveBeenCalledWith(
      'invalidate /path1 error',
      'boom'
    );
  });
});

describe('invalidateSinglePath logger behavior', () => {
  it('uses the injected console logger when invalidation fails', async () => {
    const consoleSpy = jest.fn();
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ['access_token']: 'token' }),
      })
      .mockResolvedValueOnce({ ok: false, status: 500 });

    const core = createGenerateStatsCore({
      db: {},
      auth: {},
      fetchFn,
      cryptoModule: { randomUUID: () => 'uuid' },
      env: {},
      console: { error: consoleSpy },
    });

    await core.invalidatePaths(['/path']);
    expect(consoleSpy).toHaveBeenCalledWith('invalidate /path failed: 500');
  });

  it('handles a logger that does not have an error method', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ['access_token']: 'token' }),
      })
      .mockResolvedValueOnce({ ok: false, status: 500 });

    const core = createGenerateStatsCore({
      db: {},
      auth: {},
      fetchFn,
      cryptoModule: { randomUUID: () => 'uuid' },
      env: {},
      console: {}, // No error method
    });

    // Should not throw
    await expect(
      core.invalidatePaths(['/path'], null)
    ).resolves.toBeUndefined();
  });
});

describe('generate stats helpers', () => {
  it('detects duplicate app errors by code or message', () => {
    expect(
      isDuplicateAppError({
        code: 'app/duplicate-app',
        message: 'Already exists',
      })
    ).toBe(true);
    expect(isDuplicateAppError({ message: 'project already exists' })).toBe(
      true
    );
    expect(isDuplicateAppError({ message: 'something else' })).toBe(false);
    expect(isDuplicateAppError(null)).toBe(false);
  });

  it('rejects duplicate errors when the message is not a string', () => {
    expect(
      isDuplicateAppError({
        code: 'app/duplicate-app',
        message: { error: 'Already exists' },
      })
    ).toBe(false);
  });

  it('returns false when duplicate identifiers are absent', () => {
    expect(
      isDuplicateAppError({
        code: 'app/other-error',
        message: 'different failure',
      })
    ).toBe(false);
    expect(
      isDuplicateAppError({
        code: 'app/duplicate-app',
        message: 'duplicate flag missing',
      })
    ).toBe(false);
    expect(isDuplicateAppError({ code: 'app/other-error' })).toBe(false);
  });

  it('swallows duplicate initialization errors', () => {
    const initPermission = Object.freeze({});
    const initializeFirebaseAppEffect = (_permission, initFn) => initFn();
    const init = jest
      .fn()
      .mockImplementationOnce(() => {
        throw { code: 'app/duplicate-app', message: 'Already exists' };
      })
      .mockImplementationOnce(() => {});

    expect(() =>
      initializeFirebaseApp(initPermission, init, initializeFirebaseAppEffect)
    ).not.toThrow();
    expect(init).toHaveBeenCalledTimes(1);

    const throwingInit = jest.fn(() => {
      throw new Error('boom');
    });
    expect(() =>
      initializeFirebaseApp(
        initPermission,
        throwingInit,
        initializeFirebaseAppEffect
      )
    ).toThrow('boom');
  });

  it('derives project and URL map env values with fallbacks', () => {
    expect(
      getProjectFromEnv({
        GOOGLE_CLOUD_PROJECT: 'proj',
        GCLOUD_PROJECT: 'legacy',
      })
    ).toBe('proj');
    expect(getProjectFromEnv({ GCLOUD_PROJECT: 'legacy' })).toBe('legacy');
    expect(getProjectFromEnv(null)).toBeUndefined();

    expect(getUrlMapFromEnv({ URL_MAP: 'custom-map' })).toBe('custom-map');
    expect(getUrlMapFromEnv(null)).toBe('prod-dendrite-url-map');
    expect(getUrlMapFromEnv(undefined)).toBe('prod-dendrite-url-map');

    expect(getCdnHostFromEnv({ CDN_HOST: 'cdn.example.com' })).toBe(
      'cdn.example.com'
    );
    expect(getCdnHostFromEnv({ CDN_HOST: '   ' })).toBe(
      'www.dendritestories.co.nz'
    );
    expect(getCdnHostFromEnv(null)).toBe('www.dendritestories.co.nz');
    expect(getCdnHostFromEnv(undefined)).toBe('www.dendritestories.co.nz');
  });

  it('builds HTML with top stories embedded', () => {
    const html = buildHtml(1, 2, 3, [
      { title: 'Story 1', variantCount: 5 },
      { title: 'Story 2', variantCount: 4 },
    ]);
    expect(html).toContain('Number of stories: 1');
    expect(html).toContain('Story 1');
    expect(html).toContain('Story 2');
    expect(html).toContain(
      `/statsGoogleAuthModule.js?v=${GOOGLE_AUTH_STATUS_ASSET_VERSION}`
    );
  });

  it('renders Stats page even when top stories are absent', () => {
    const html = buildHtml(4, 5, 6);
    expect(html).toContain('renderTopStories([]);');
    expect(html).toContain('Number of pages: 5');
    expect(html).not.toContain('Story 1');
  });
});

it('requires admin credentials even for a scheduler and returns only daily aggregates', async () => {
  const doc = data => ({ data: () => data });
  const db = {
    collection: () => ({
      doc: day => ({
        get: () => ({
          ...doc(
            day.endsWith('30')
              ? undefined
              : { anonymous: 0, registered: 4, paymentMethod: 3, secret: 1 }
          ),
          exists: !day.endsWith('30'),
        }),
      }),
      where: () => ({
        select: () => ({
          get: () => ({
            docs: ['settled', 'released', 'settled'].map(status =>
              doc({ status, operationId: 'start-story' })
            ),
          }),
        }),
      }),
    }),
  };
  const core = createGenerateStatsCore({
    db,
    env: {},
    auth: { verifyIdToken: async () => ({ uid: ADMIN_UID }) },
    verifySchedulerRequest: async () => true,
    loadActivity: async day => {
      if (day.endsWith('30')) throw Error();
      return { 'read-dendrite-help': 0 };
    },
  });
  mockReq.body = { report: 'activity' };
  await core.handleRequest(permission, mockReq, mockRes);
  expect(mockRes.statusCode).toBe(401);
  mockReq.authorization = 'Bearer valid-token';
  const clock = jest
    .spyOn(Date, 'now')
    .mockReturnValue(Date.parse('2027-01-06T00:00Z'));
  try {
    await core.handleRequest(permission, mockReq, mockRes);
    const { days } = mockRes.jsonResponse;
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({
      day: '2026-12-30',
      logs: {},
      recorded: false,
    });
    expect(days[6]).toEqual({
      day: '2027-01-05',
      logs: { 'read-dendrite-help': 0 },
      settled: { 'start-story': 2 },
      recorded: true,
      balances: { anonymous: 0, registered: 4, positive: 3 },
    });
    db.collection = () => {
      throw Error();
    };
    await core.handleRequest(permission, mockReq, mockRes);
    expect(mockRes.statusCode).toBe(503);
  } finally {
    clock.mockRestore();
  }
});

import { jest } from '@jest/globals';
import { createEffectHttpBoundary } from '../../../../src/cloud/allow-effects.js';
import {
  createHandleSubmit,
  pageFundingRejected,
  createSubmitNewPageApp,
  createSubmitNewPageRequestHandler,
} from '../../../../src/core/cloud/submit-new-page/submit-new-page-core.js';

const INCOMING_OPTION_KEY = 'incoming_option';
const TEST_ALLOW_EFFECTS =
  /** @type {import('../../../../types/allow-effects').AllowEffects} */ (
    /** @type {unknown} */ (Object.freeze({}))
  );

/**
 *
 * @param deps
 */
/**
 * Create an HTTP-shaped test handler with a fixture permission.
 * @param {object} deps Submit-new-page handler dependencies.
 * @returns {(request: object) => Promise<object>} Test request handler.
 */
function createTestSubmitHandler(deps) {
  const submit = createHandleSubmit(deps);
  return request => submit(TEST_ALLOW_EFFECTS, request);
}

/**
 * Create a mock request tailored for the submit-new-page handler.
 * @param {object} [body] Body payload provided to the handler.
 * @param {object} [headers] Header values keyed by their case-insensitive names.
 * @returns {{ body: object, get: (name: string) => string | undefined }} Mock request object exposing a get helper.
 */
function createRequest(body = {}, headers = {}) {
  const normalizedHeaders = Object.entries(headers).reduce(
    (acc, [key, value]) => ({ ...acc, [key.toLowerCase()]: value }),
    {}
  );

  return {
    body,
    get: name => normalizedHeaders[name.toLowerCase()],
  };
}

const baseDeps = () => ({
  verifyIdToken: jest.fn().mockResolvedValue({ uid: 'user-1' }),
  saveSubmission: jest.fn().mockResolvedValue(),
  randomUUID: jest.fn().mockReturnValue('uuid-1'),
  serverTimestamp: jest.fn().mockReturnValue('ts'),
  parseIncomingOption: jest.fn().mockReturnValue({ optionId: 'opt-1' }),
  findExistingOption: jest.fn().mockResolvedValue('Option :: 1'),
  findExistingPage: jest.fn().mockResolvedValue('/pages/1'),
});

describe('createHandleSubmit', () => {
  it('requires a valid key and scopes the accepted submission to the verified author', async () => {
    const deps = {
      ...baseDeps(),
      hashUsageRequest: jest.fn(value => `hash:${value}`),
    };
    const handler = createTestSubmitHandler(deps);
    const body = { [INCOMING_OPTION_KEY]: 'Option 1', content: 'New page' };
    const headers = { Authorization: 'Bearer token-123' };
    await expect(handler(createRequest(body, headers))).resolves.toEqual({
      status: 400,
      body: { error: 'idempotency_key_required' },
    });
    deps.verifyIdToken.mockResolvedValueOnce({});
    expect((await handler(createRequest(body, headers))).status).toBe(401);
    const submissionKey = '12345678-1234-1234-1234-123456789abc';
    const result = await handler(
      createRequest({ ...body, submissionKey }, headers)
    );
    expect(result.status).toBe(201);
    expect(result.body.id).toBe(
      `hash:${JSON.stringify(['user-1', submissionKey])}`
    );
    expect(result.body).not.toHaveProperty('requestFingerprint');
    expect(deps.saveSubmission.mock.calls[0][2]).toHaveProperty(
      'requestFingerprint'
    );
  });

  it('saves a submission for a valid incoming option', async () => {
    const deps = baseDeps();
    const handler = createTestSubmitHandler(deps);

    const request = createRequest(
      {
        [INCOMING_OPTION_KEY]: ' Option 1 ',
        content: 'Line1\r\nLine2',
        author: ' Alice ',
        option0: ' First ',
        option1: '',
        option2: null,
        option3: ' Second ',
      },
      { Authorization: 'Bearer token-123' }
    );

    const result = await handler(request);

    expect(result).toEqual({
      status: 201,
      body: {
        id: 'uuid-1',
        incomingOptionFullName: 'Option :: 1',
        pageNumber: null,
        content: 'Line1\nLine2',
        author: 'Alice',
        authorId: 'user-1',
        options: ['First', 'Second'],
      },
    });

    expect(deps.verifyIdToken).toHaveBeenCalledWith('token-123');
    expect(deps.saveSubmission).toHaveBeenCalledWith(
      TEST_ALLOW_EFFECTS,
      'uuid-1',
      {
        incomingOptionFullName: 'Option :: 1',
        pageNumber: null,
        content: 'Line1\nLine2',
        author: 'Alice',
        authorId: 'user-1',
        options: ['First', 'Second'],
        createdAt: 'ts',
      }
    );
    expect(deps.serverTimestamp).toHaveBeenCalledTimes(1);
  });

  it('requires exactly one of incoming option or page', async () => {
    const deps = baseDeps();
    const handler = createTestSubmitHandler(deps);

    const result = await handler(
      createRequest({ [INCOMING_OPTION_KEY]: 'one', page: '2' })
    );

    expect(result).toEqual({
      status: 400,
      body: {
        error: 'must provide exactly one of incoming option or page',
      },
    });
    expect(deps.saveSubmission).not.toHaveBeenCalled();
  });

  it('validates incoming options', async () => {
    const deps = baseDeps();
    deps.parseIncomingOption.mockReturnValue(null);
    const handler = createTestSubmitHandler(deps);

    const result = await handler(
      createRequest({ [INCOMING_OPTION_KEY]: 'bad' })
    );

    expect(result).toEqual({
      status: 400,
      body: { error: 'invalid incoming option' },
    });
    expect(deps.findExistingOption).not.toHaveBeenCalled();
  });

  it('rejects unknown incoming options', async () => {
    const deps = baseDeps();
    deps.findExistingOption.mockResolvedValue(null);
    const handler = createTestSubmitHandler(deps);

    const result = await handler(
      createRequest({ [INCOMING_OPTION_KEY]: 'missing' })
    );

    expect(result).toEqual({
      status: 400,
      body: { error: 'incoming option not found' },
    });
  });

  it('accepts incoming options with repeated separators after normalization', async () => {
    const deps = baseDeps();
    const handler = createTestSubmitHandler(deps);

    const result = await handler(
      createRequest({ [INCOMING_OPTION_KEY]: '12--Alpha-34' })
    );

    expect(deps.parseIncomingOption).toHaveBeenCalledWith('12--Alpha-34');
    expect(deps.findExistingOption).toHaveBeenCalled();
    expect(result).toEqual({
      status: 201,
      body: {
        id: 'uuid-1',
        incomingOptionFullName: 'Option :: 1',
        pageNumber: null,
        content: '',
        author: '???',
        authorId: null,
        options: [],
      },
    });
  });

  it('parses incoming options with mixed separators consistently', async () => {
    const deps = baseDeps();
    const handler = createTestSubmitHandler(deps);

    const result = await handler(
      createRequest({ [INCOMING_OPTION_KEY]: '12___Alpha--34' })
    );

    expect(deps.parseIncomingOption).toHaveBeenCalledWith('12___Alpha--34');
    expect(deps.findExistingOption).toHaveBeenCalled();
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({
      incomingOptionFullName: 'Option :: 1',
      pageNumber: null,
      content: '',
      author: '???',
      authorId: null,
      options: [],
    });
  });
});

describe('createHandleSubmit page and HTTP behavior', () => {
  it('validates page submissions', async () => {
    const deps = baseDeps();
    const handler = createTestSubmitHandler(deps);

    const invalidPage = await handler(createRequest({ page: 'not-a-number' }));
    expect(invalidPage).toEqual({
      status: 400,
      body: { error: 'invalid page' },
    });

    deps.findExistingPage.mockResolvedValue(null);
    const missingPage = await handler(createRequest({ page: '42' }));
    expect(missingPage).toEqual({
      status: 400,
      body: { error: 'page not found' },
    });
    expect(deps.findExistingPage).toHaveBeenCalledWith(42);
  });

  it('ignores invalid auth tokens when saving a page submission', async () => {
    const deps = baseDeps();
    deps.verifyIdToken.mockRejectedValue(new Error('nope'));
    deps.findExistingPage.mockResolvedValue('/pages/10');
    const handler = createTestSubmitHandler(deps);

    const request = createRequest(
      {
        page: '10',
        content: 'Hello',
        author: 'Bob',
      },
      { authorization: 'Bearer bad-token' }
    );

    const result = await handler(request);

    expect(result).toEqual({
      status: 201,
      body: {
        id: 'uuid-1',
        incomingOptionFullName: null,
        pageNumber: 10,
        content: 'Hello',
        author: 'Bob',
        authorId: null,
        options: [],
      },
    });

    expect(deps.verifyIdToken).toHaveBeenCalledWith('bad-token');
    expect(deps.saveSubmission).toHaveBeenCalledWith(
      TEST_ALLOW_EFFECTS,
      'uuid-1',
      {
        incomingOptionFullName: null,
        pageNumber: 10,
        content: 'Hello',
        author: 'Bob',
        authorId: null,
        options: [],
        createdAt: 'ts',
      }
    );
  });

  it('omits the author id when the token lacks a uid', async () => {
    const deps = baseDeps();
    deps.verifyIdToken.mockResolvedValue({});
    deps.findExistingPage.mockResolvedValue('/pages/7');
    const handler = createTestSubmitHandler(deps);

    const result = await handler(
      createRequest(
        { page: '7', content: 'Hi', author: 'Sam' },
        { Authorization: 'Bearer token' }
      )
    );

    expect(result.body.authorId).toBeNull();
    expect(deps.verifyIdToken).toHaveBeenCalledWith('token');
  });

  it('falls back to missing headers when request.get is unavailable', async () => {
    const deps = baseDeps();
    deps.findExistingPage.mockResolvedValue('/pages/5');
    const handler = createTestSubmitHandler(deps);

    const request = { body: { page: '5', content: 'Hi', author: 'Sam' } };

    const result = await handler(request);

    expect(result.status).toBe(201);
    expect(deps.verifyIdToken).not.toHaveBeenCalled();
    expect(deps.saveSubmission).toHaveBeenCalledWith(
      TEST_ALLOW_EFFECTS,
      'uuid-1',
      {
        incomingOptionFullName: null,
        pageNumber: 5,
        content: 'Hi',
        author: 'Sam',
        authorId: null,
        options: [],
        createdAt: 'ts',
      }
    );
  });

  it('returns an error when no identifying fields are provided', async () => {
    const deps = baseDeps();
    const handler = createTestSubmitHandler(deps);

    const result = await handler({});

    expect(result).toEqual({
      status: 400,
      body: {
        error: 'must provide exactly one of incoming option or page',
      },
    });
    expect(deps.saveSubmission).not.toHaveBeenCalled();
  });

  it('defaults the author to ??? when the client omits it', async () => {
    const deps = baseDeps();
    deps.findExistingPage.mockResolvedValue('/pages/7');
    const handler = createTestSubmitHandler(deps);

    const result = await handler(
      createRequest(
        { page: '7', content: 'Story' },
        { Authorization: 'Bearer token-123' }
      )
    );

    expect(result).toEqual({
      status: 201,
      body: {
        id: 'uuid-1',
        incomingOptionFullName: null,
        pageNumber: 7,
        content: 'Story',
        author: '???',
        authorId: 'user-1',
        options: [],
      },
    });

    expect(deps.saveSubmission).toHaveBeenCalledWith(
      TEST_ALLOW_EFFECTS,
      'uuid-1',
      {
        incomingOptionFullName: null,
        pageNumber: 7,
        content: 'Story',
        author: '???',
        authorId: 'user-1',
        options: [],
        createdAt: 'ts',
      }
    );
  });

  it('defaults an empty author to ???', async () => {
    const deps = baseDeps();
    deps.findExistingPage.mockResolvedValue('/pages/7');
    const handler = createTestSubmitHandler(deps);

    const result = await handler(
      createRequest(
        { page: '7', content: 'Story', author: '   ' },
        { Authorization: 'Bearer token-123' }
      )
    );

    expect(result.body.author).toBe('???');
  });

  it('bridges submit results to the HTTP response', async () => {
    const handleSubmitCore = jest.fn().mockResolvedValue({
      status: 202,
      body: { ok: true },
    });
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const sendResponse = jest.fn((permission, response, status, body) =>
      response.status(status).json(body)
    );

    const handle = createSubmitNewPageRequestHandler(
      handleSubmitCore,
      createEffectHttpBoundary,
      sendResponse
    );
    const req = {};
    await handle(req, res);
    await handle(req, res);

    const firstPermission = handleSubmitCore.mock.calls[0][0];
    const secondPermission = handleSubmitCore.mock.calls[1][0];
    expect(firstPermission).not.toBe(secondPermission);
    expect(Object.isFrozen(firstPermission)).toBe(true);
    expect(handleSubmitCore).toHaveBeenNthCalledWith(1, firstPermission, req);
    expect(handleSubmitCore).toHaveBeenNthCalledWith(2, secondPermission, req);
    expect(res.status).toHaveBeenCalledWith(202);
    expect(res.json).toHaveBeenCalledWith({ ok: true });
    expect(sendResponse).toHaveBeenNthCalledWith(1, firstPermission, res, 202, {
      ok: true,
    });
    expect(sendResponse).toHaveBeenNthCalledWith(
      2,
      secondPermission,
      res,
      202,
      { ok: true }
    );
  });

  it('mints a fresh permission for each HTTP request and forwards it to persistence', async () => {
    const deps = baseDeps();
    const handler = createTestSubmitHandler(deps);
    await handler(
      createRequest({ page: '3', content: 'hello', author: 'Ada' })
    );
    expect(deps.saveSubmission).toHaveBeenCalledWith(
      TEST_ALLOW_EFFECTS,
      'uuid-1',
      expect.objectContaining({ pageNumber: 3 })
    );
  });

  it('builds an app that wires cors and request handlers', () => {
    const use = jest.fn();
    const post = jest.fn();
    const express = jest.fn(() => ({ use, post }));
    express.json = jest.fn(() => 'json-middleware');
    express.urlencoded = jest.fn(() => 'urlencoded-middleware');
    const cors = jest.fn(options => ({ options }));
    const handleSubmit = jest.fn();

    const useMiddleware = jest.fn((permission, appInstance, middleware) =>
      appInstance.use(middleware)
    );
    const registerPost = jest.fn((permission, appInstance, path, handler) =>
      appInstance.post(path, handler)
    );
    const app = createSubmitNewPageApp(TEST_ALLOW_EFFECTS, {
      express,
      cors,
      allowedOrigins: ['https://example.test'],
      handleSubmit,
      useMiddleware,
      registerPost,
    });

    expect(app).toEqual({ use, post });
    expect(express).toHaveBeenCalledTimes(1);
    expect(cors).toHaveBeenCalledTimes(1);
    expect(use).toHaveBeenCalledTimes(3);
    expect(post).toHaveBeenCalledWith('/', handleSubmit);
    expect(useMiddleware).toHaveBeenCalledTimes(3);
    expect(useMiddleware).toHaveBeenNthCalledWith(
      1,
      TEST_ALLOW_EFFECTS,
      app,
      expect.any(Object)
    );
    expect(registerPost).toHaveBeenCalledWith(
      TEST_ALLOW_EFFECTS,
      app,
      '/',
      handleSubmit
    );

    const [corsOptions] = cors.mock.calls[0];
    const allowOrigin = jest.fn();
    const denyOrigin = jest.fn();
    corsOptions.origin('https://example.test', allowOrigin);
    corsOptions.origin('https://denied.test', denyOrigin);

    expect(allowOrigin).toHaveBeenCalledWith(null, true);
    expect(denyOrigin).toHaveBeenCalledWith(expect.any(Error));
  });
});

it.each([
  ['insufficient_funds', 402],
  ['pricing_unavailable', 503],
])(
  'returns %s when billing refuses to queue the page',
  async (reason, status) => {
    const deps = baseDeps();
    deps.saveSubmission.mockRejectedValue(pageFundingRejected(reason));
    const result = await createTestSubmitHandler(deps)(
      createRequest({ page: '1', content: 'Example', author: 'Alice' })
    );
    expect(result).toEqual({ status, body: { error: reason } });
  }
);

it('propagates unexpected enqueue failures', async () => {
  const deps = baseDeps();
  const failure = new Error('database unavailable');
  deps.saveSubmission.mockRejectedValue(failure);
  await expect(
    createTestSubmitHandler(deps)(
      createRequest({ page: '1', content: 'Example', author: 'Alice' })
    )
  ).rejects.toBe(failure);
});

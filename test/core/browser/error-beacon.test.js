import { jest } from '@jest/globals';
import {
  createErrorBeaconHandlers,
  createErrorBeaconReporter,
  createErrorBeaconSendBeaconReporter,
  normalizeErrorPayload,
} from '../../../src/core/browser/error-beacon.js';
import { sanitizeUrl } from '../../../src/logic/boundary/error-reporting/url.js';

describe('normalizeErrorPayload', () => {
  it('returns null for nullish errors', () => {
    expect(
      normalizeErrorPayload({
        error: null,
        source: 'console.error',
        getUrl: () => '',
        getNow: () => 0,
      })
    ).toBeNull();
  });

  it('returns null for undefined errors', () => {
    expect(
      normalizeErrorPayload({
        error: undefined,
        source: 'console.error',
        getUrl: () => '',
        getNow: () => 0,
      })
    ).toBeNull();
  });

  it('serializes plain objects when no error instance exists', () => {
    const payload = normalizeErrorPayload({
      error: { foo: 'bar' },
      source: 'console.error',
      getUrl: () => 'https://example.test/page',
      getNow: () => 1234,
    });

    expect(payload).toMatchObject({
      message: '{"foo":"bar"}',
      stack: '',
      source: 'console.error',
    });
  });

  it('stringifies primitive values', () => {
    const payload = normalizeErrorPayload({
      error: 123,
      source: 'console.error',
      getUrl: () => '',
      getNow: () => 1234,
    });

    expect(payload.message).toBe('123');
  });

  it('falls back to Object.prototype.toString when JSON serialization fails', () => {
    const circular = {};
    circular.self = circular;

    const payload = normalizeErrorPayload({
      error: circular,
      source: 'console.error',
      getUrl: () => '',
      getNow: () => 1234,
    });

    expect(payload.message).toBe('[object Object]');
  });

  it('uses the built-in object fallback instead of a custom stringifier', () => {
    const circular = { toString: () => 'custom string' };
    circular.self = circular;

    const payload = normalizeErrorPayload({
      error: circular,
      source: 'console.error',
      getUrl: () => '',
      getNow: () => 1234,
    });

    expect(payload.message).toBe('[object Object]');
  });

  it('includes message, stack, URL, and dedupe key', () => {
    const payload = normalizeErrorPayload({
      error: new Error('boom'),
      source: 'console.error',
      getUrl: () => 'https://example.test/page?token=secret#frag',
      getNow: () => 1234,
    });

    expect(payload).toMatchObject({
      message: 'boom',
      url: 'https://example.test/page',
      clientTimestamp: new Date(1234).toISOString(),
      source: 'console.error',
    });
    expect(payload.dedupeKey).toContain('boom\u0000Error: boom');
    expect(payload.dedupeKey).toContain(
      'https://example.test/page?token=secret#frag'
    );
    expect(payload.stack).toContain('Error: boom');
  });

  it('uses the error name when the message is empty', () => {
    const err = new Error();
    err.name = 'CustomError';
    const payload = normalizeErrorPayload({
      error: err,
      source: 'window.error',
      getUrl: () => '',
      getNow: () => 0,
    });

    expect(payload.message).toBe('CustomError');
  });

  it('falls back to the default error name when the name is empty', () => {
    const err = new Error();
    err.name = '';
    const payload = normalizeErrorPayload({
      error: err,
      source: 'window.error',
      getUrl: () => undefined,
      getNow: () => 0,
    });

    expect(payload.message).toBe('Error');
    expect(payload.url).toBe('');
  });

  it('reads a stack from a stack-like object', () => {
    const payload = normalizeErrorPayload({
      error: { stack: 'stack trace', message: 'hi' },
      source: 'window.error',
      getUrl: () => '',
      getNow: () => 0,
    });

    expect(payload.stack).toBe('stack trace');
  });

  it('does not treat a non-string Error stack as a usable stack', () => {
    const error = new Error('boom');
    error.stack = 42;

    const payload = normalizeErrorPayload({
      error,
      source: 'window.error',
      getUrl: () => '',
      getNow: () => 0,
    });

    expect(payload.stack).toBe('');
  });

  it('returns the first string stack without reading it through the fallback path', () => {
    const error = new Error('boom');
    let reads = 0;
    Object.defineProperty(error, 'stack', {
      configurable: true,
      get: () => {
        reads += 1;
        return reads <= 2 ? 'first stack' : 42;
      },
    });

    const payload = normalizeErrorPayload({
      error,
      source: 'window.error',
      getUrl: () => '',
      getNow: () => 0,
    });

    expect(payload.stack).toBe('first stack');
    expect(reads).toBe(2);
  });

  it('does not read stack values from callable non-object values', () => {
    const callable = () => {};
    callable.stack = 'callable stack';

    const payload = normalizeErrorPayload({
      error: callable,
      source: 'window.error',
      getUrl: () => '',
      getNow: () => 0,
    });

    expect(payload.stack).toBe('');
  });

  it('keeps the original URL in the dedupe key while sanitizing the payload URL', () => {
    const error = new Error('boom');
    const originalUrl = 'https://example.test/page?token=secret#frag';
    const payload = normalizeErrorPayload({
      error,
      source: 'window.error',
      getUrl: () => originalUrl,
      getNow: () => 0,
    });

    expect(payload.url).toBe('https://example.test/page');
    expect(payload.dedupeKey).toBe(
      `boom\u0000${error.stack}\u0000${originalUrl}`
    );
  });

  it('uses an empty URL component consistently when the URL is unavailable', () => {
    const error = new Error('boom');
    const payload = normalizeErrorPayload({
      error,
      source: 'window.error',
      getUrl: () => undefined,
      getNow: () => 0,
    });

    expect(payload.url).toBe('');
    expect(payload.dedupeKey).toBe(`boom\u0000${error.stack}\u0000`);
  });

  it('sanitizes URLs before reporting', () => {
    expect(sanitizeUrl('https://example.com/page.html?token=secret#frag')).toBe(
      'https://example.com/page.html'
    );
    expect(sanitizeUrl('not a url')).toBe('');
  });
});

describe('createErrorBeaconHandlers', () => {
  it.each([
    ['Error loading module ./game.js:', new TypeError('Failed to fetch')],
    ['Error fetching blog data:', new SyntaxError('Invalid JSON')],
  ])('keeps the error details for %s', (message, error) => {
    const reportBeacon = jest.fn();
    const handlers = createErrorBeaconHandlers({
      reportBeacon,
      getUrl: () => 'https://example.test/page?token=secret',
      getNow: () => 0,
    });

    handlers.logError(message, error);

    const [payload] = reportBeacon.mock.calls[0];
    expect(JSON.parse(payload.message)).toEqual([
      message,
      { name: error.name, message: error.message },
    ]);
    expect(payload.url).toBe('https://example.test/page');
  });

  it('reports console errors once and forwards the original logger call', () => {
    const reportBeacon = jest.fn();
    const logError = jest.fn();
    const handlers = createErrorBeaconHandlers({
      reportBeacon,
      getUrl: () => 'https://example.test/page',
      getNow: () => 1234,
      logError,
    });

    const error = new Error('boom');
    handlers.logError(error);
    handlers.logError(error);

    expect(logError).toHaveBeenCalledWith(error);
    expect(reportBeacon).toHaveBeenCalledTimes(1);
    expect(reportBeacon.mock.calls[0][0]).toMatchObject({
      message: 'boom',
      source: 'console.error',
    });
  });

  it('reports window errors and unhandled rejections', () => {
    const reportBeacon = jest.fn();
    const handlers = createErrorBeaconHandlers({
      reportBeacon,
      getUrl: () => 'https://example.test/page',
      getNow: () => 1234,
    });

    handlers.handleWindowError({
      error: new Error('window boom'),
      message: 'window boom',
    });
    handlers.handleUnhandledRejection({ reason: new Error('reject boom') });

    expect(reportBeacon).toHaveBeenCalledTimes(2);
    expect(reportBeacon.mock.calls[0][0]).toMatchObject({
      source: 'window.error',
      message: 'window boom',
    });
    expect(reportBeacon.mock.calls[1][0]).toMatchObject({
      source: 'unhandledrejection',
      message: 'reject boom',
    });
  });

  it('uses fallback event fields when explicit error fields are absent', () => {
    const reportBeacon = jest.fn();
    const handlers = createErrorBeaconHandlers({
      reportBeacon,
      getUrl: () => 'https://example.test/page',
      getNow: () => 1234,
    });

    handlers.handleWindowError({ message: 'window fallback' });
    handlers.handleUnhandledRejection({ reason: 'reject fallback' });

    expect(reportBeacon).toHaveBeenCalledTimes(2);
    expect(reportBeacon.mock.calls[0][0]).toMatchObject({
      source: 'window.error',
      message: 'window fallback',
    });
    expect(reportBeacon.mock.calls[1][0]).toMatchObject({
      source: 'unhandledrejection',
      message: 'reject fallback',
    });
  });

  it('falls back to the raw event object when no detail fields are present', () => {
    const reportBeacon = jest.fn();
    const handlers = createErrorBeaconHandlers({
      reportBeacon,
      getUrl: () => 'https://example.test/page',
      getNow: () => 1234,
    });

    handlers.handleWindowError({ fallback: 'window' });
    handlers.handleUnhandledRejection({ fallback: 'rejection' });

    expect(reportBeacon).toHaveBeenCalledTimes(2);
    expect(reportBeacon.mock.calls[0][0]).toMatchObject({
      source: 'window.error',
      message: '{"fallback":"window"}',
    });
    expect(reportBeacon.mock.calls[1][0]).toMatchObject({
      source: 'unhandledrejection',
      message: '{"fallback":"rejection"}',
    });
  });

  it('passes multiple console arguments through as a payload array', () => {
    const reportBeacon = jest.fn();
    const handlers = createErrorBeaconHandlers({
      reportBeacon,
      getUrl: () => '',
      getNow: () => 0,
      logError: jest.fn(),
    });

    handlers.logError('first', 'second');

    expect(reportBeacon).toHaveBeenCalledTimes(1);
    expect(reportBeacon.mock.calls[0][0].message).toBe('["first","second"]');
  });

  it('drops duplicate payloads after the first report', () => {
    const reportBeacon = jest.fn();
    const handlers = createErrorBeaconHandlers({
      reportBeacon,
      getUrl: () => 'https://example.test/page',
      getNow: () => 1234,
    });
    const error = new Error('dup');

    handlers.handleWindowError({
      error,
      message: 'dup',
    });
    handlers.handleWindowError({
      error,
      message: 'dup',
    });

    expect(reportBeacon).toHaveBeenCalledTimes(1);
  });

  it('ignores undefined console errors', () => {
    const reportBeacon = jest.fn();
    const handlers = createErrorBeaconHandlers({
      reportBeacon,
      getUrl: () => '',
      getNow: () => 0,
    });

    handlers.logError(undefined);

    expect(reportBeacon).not.toHaveBeenCalled();
  });
});

describe('createErrorBeaconReporter', () => {
  const permission = Object.freeze({});
  const bindEffectBoundary = handler => handler(permission);

  test('does not fetch when the endpoint is not configured', () => {
    const fetchFn = jest.fn();
    const reporter = createErrorBeaconReporter(bindEffectBoundary, fetchFn, '');

    reporter({ message: 'ignored' });

    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('no-ops when fetch is unavailable', () => {
    const reporter = createErrorBeaconReporter(
      bindEffectBoundary,
      undefined,
      '/prod-errors'
    );
    expect(() => reporter({ message: 'boom' })).not.toThrow();
  });

  it('posts JSON with credentials omitted when fetch exists', async () => {
    const fetchFn = jest.fn(() => Promise.resolve({ ok: true }));
    const reporter = createErrorBeaconReporter(
      bindEffectBoundary,
      fetchFn,
      '/prod-errors'
    );

    reporter({ message: 'boom' });

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith(
      permission,
      '/prod-errors',
      expect.objectContaining({
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        keepalive: true,
      })
    );
    expect(fetchFn.mock.calls[0][2].headers).toMatchObject({
      'Content-Type': 'application/json',
    });
    expect(fetchFn.mock.calls[0][2].body).toBe(
      JSON.stringify({ message: 'boom' })
    );
  });

  it('swallows beacon send rejections', async () => {
    const fetchFn = jest.fn(() => Promise.reject(new Error('send failed')));
    const reporter = createErrorBeaconReporter(
      bindEffectBoundary,
      fetchFn,
      '/prod-errors'
    );

    reporter({ message: 'boom' });
    await Promise.resolve();

    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('createErrorBeaconSendBeaconReporter', () => {
  const permission = Object.freeze({});
  const bindEffectBoundary = handler => handler(permission);

  it('sends JSON as a simple text body to avoid a CORS preflight', () => {
    const sendBeacon = jest.fn(() => true);
    const reporter = createErrorBeaconSendBeaconReporter(
      bindEffectBoundary,
      sendBeacon,
      '/prod-errors'
    );

    reporter({ message: 'boom' });

    expect(sendBeacon).toHaveBeenCalledWith(
      permission,
      '/prod-errors',
      '{"message":"boom"}'
    );
  });

  it('no-ops when sendBeacon is unavailable', () => {
    const reporter = createErrorBeaconSendBeaconReporter(
      bindEffectBoundary,
      undefined,
      '/prod-errors'
    );

    expect(() => reporter({ message: 'boom' })).not.toThrow();
  });

  it('swallows rejected sendBeacon permission boundaries', async () => {
    const rejectedBoundary = () => Promise.reject(new Error('denied'));
    const reporter = createErrorBeaconSendBeaconReporter(
      rejectedBoundary,
      jest.fn(),
      '/prod-errors'
    );

    expect(() => reporter({ message: 'boom' })).not.toThrow();
    await Promise.resolve();
  });
});

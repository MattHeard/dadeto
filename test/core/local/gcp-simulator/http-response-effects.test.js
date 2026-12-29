import { jest } from '@jest/globals';
import {
  createResponseEffects,
  createErrorLogger,
  sendHttpResponse,
  setHttpResponseHeader,
} from '../../../../src/local/gcp-simulator/http-response-effects.js';

describe('simulator HTTP response effects', () => {
  it('sets headers through the permission-first adapter', () => {
    const permission = Object.freeze({ response: true });
    const response = { set: jest.fn() };

    setHttpResponseHeader(permission, response, 'Vary', 'Origin');

    expect(response.set).toHaveBeenCalledWith('Vary', 'Origin');
  });

  it('sends a status and body through the permission-first adapter', () => {
    const permission = Object.freeze({ response: true });
    const send = jest.fn();
    const response = { status: jest.fn(() => ({ send })) };

    sendHttpResponse(permission, response, {
      status: 204,
      body: '',
      method: 'send',
    });

    expect(response.status).toHaveBeenCalledWith(204);
    expect(send).toHaveBeenCalledWith('');
  });

  it('adapts local search response headers, statuses, and JSON delivery', () => {
    const permission = Object.freeze({ response: true });
    const json = jest.fn();
    const setHeader = jest.fn();
    const statusJson = jest.fn();
    const status = jest.fn(() => ({ json: statusJson }));
    const response = { json, setHeader, status };
    const effects = createResponseEffects(response);

    effects.setHeader(permission, 'Vary', 'Origin');
    effects.setStatus(permission, 400);
    effects.sendJson(permission, { valid: false });
    effects.sendJson(permission, { valid: true }, 204);

    expect(setHeader).toHaveBeenCalledWith('Vary', 'Origin');
    expect(status.mock.calls).toEqual([[400], [204]]);
    expect(json).toHaveBeenCalledWith({ valid: false });
    expect(statusJson).toHaveBeenCalledWith({ valid: true });
  });

  it('allows local search responses without a header writer', () => {
    const response = {
      json: jest.fn(),
      status: jest.fn(),
    };
    const effects = createResponseEffects(response);

    expect(
      effects.setHeader(Object.freeze({ response: true }), 'Vary', 'Origin')
    ).toBeUndefined();
  });

  it('logs errors through the permission-first adapter', () => {
    const permission = Object.freeze({ log: true });
    const error = new Error('invalidation failed');
    const logger = { error: jest.fn() };

    createErrorLogger(logger)(permission, 'invalidation failed', error);

    expect(logger.error).toHaveBeenCalledWith('invalidation failed', error);
  });

  it('tolerates a missing logger or error method', () => {
    expect(createErrorLogger(undefined)({}, 'missing')).toBeUndefined();
    expect(createErrorLogger({})({}, 'missing')).toBeUndefined();
  });
});

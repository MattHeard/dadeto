import { jest } from '@jest/globals';

describe('cloud submit-new-page entrypoint', () => {
  it('passes the core submit factory into the runtime adapter', async () => {
    const createHandleSubmit = jest.fn();
    const createSubmitNewPageApp = jest.fn(() => ({ app: true }));
    const createSubmitNewPageRequestHandler = jest.fn(() => 'handler');
    const createSubmitNewPageRuntime = jest.fn(() => 'core-handler');
    const functions = {
      region: jest.fn(() => ({
        https: { onRequest: jest.fn(() => 'handle') },
      })),
    };
    const express = jest.fn();
    const cors = jest.fn();
    const createFirebaseAppManager = jest.fn();
    const getFirestoreInstance = jest.fn();
    const getAuth = jest.fn();
    const crypto = {
      randomUUID: jest.fn(),
      createHash: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      digest: jest.fn(() => 'digest'),
    };
    const environment = {};
    const info = jest.fn();
    const createObservedSaveSubmission = jest.fn();
    const observePageSubmissionFunding = jest.fn(save => save);
    await jest.unstable_mockModule(
      '../../src/cloud/submit-new-story/shadow.js',
      () => ({ createObservedSaveSubmission })
    );
    await jest.unstable_mockModule(
      '../../src/cloud/submit-new-page/marketing-shadow.js',
      () => ({ observePageSubmissionFunding })
    );
    const FieldValue = {};
    const helpers = {
      parseIncomingOption: jest.fn(),
      findExistingOption: jest.fn(),
      findExistingPage: jest.fn(),
    };

    await jest.unstable_mockModule(
      '../../src/cloud/submit-new-page/submit-new-page-gcf.js',
      () => ({
        functions,
        FieldValue,
        getAuth,
        express,
        cors,
        crypto,
        createFirebaseAppManager,
        getFirestoreInstance,
        getEnvironmentVariables: jest.fn(() => environment),
      })
    );
    await jest.unstable_mockModule(
      '../../src/core/cloud/submit-new-page/submit-new-page-core.js',
      () => ({
        ...helpers,
        createHandleSubmit,
        createSubmitNewPageApp,
        createSubmitNewPageRequestHandler,
      })
    );
    await jest.unstable_mockModule(
      '../../src/cloud/submit-new-page/runtime.js',
      () => ({ createSubmitNewPageRuntime })
    );
    await jest.unstable_mockModule(
      '../../src/cloud/submit-new-page/cors-config.js',
      () => ({ getAllowedOrigins: jest.fn(() => []) })
    );
    await jest.unstable_mockModule('firebase-admin/app', () => ({
      initializeApp: jest.fn(),
    }));

    jest.unstable_mockModule(
      'firebase-functions/logger',
      () => ({ info, warn: jest.fn() }),
      { virtual: true }
    );
    const module = await import('../../src/cloud/submit-new-page/index.js');

    expect(createSubmitNewPageRuntime).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        createHandleSubmit,
        createFirebaseAppManager,
        getFirestoreInstance,
        getAuth,
        FieldValue,
        ...helpers,
      })
    );
    expect(Object.isFrozen(createSubmitNewPageRuntime.mock.calls[0][0])).toBe(
      true
    );
    expect(createSubmitNewPageApp).toHaveBeenCalledWith(
      createSubmitNewPageRuntime.mock.calls[0][0],
      expect.objectContaining({ handleSubmit: 'handler' })
    );
    expect(module.handle).toBe('handle');
    const [permission, options] = createSubmitNewPageRuntime.mock.calls[0];
    expect(options.hashUsageRequest).toBeUndefined();
    verifyObservedWriter();
    /** Check the runtime writer and its telemetry callbacks. */
    function verifyObservedWriter() {
      const save = jest.fn();
      options.observeSubmission(save);
      expect(observePageSubmissionFunding).toHaveBeenCalledWith(
        save,
        environment
      );
      const [writer, random, now, log] =
        createObservedSaveSubmission.mock.calls[0];
      expect(writer).toBe(save);
      expect(random).toBe(crypto.randomUUID);
      expect(Number.isFinite(now())).toBe(true);
      log('event', { count: 2 });
      expect(info).toHaveBeenCalledWith('event', {
        count: 2,
        intentId: 'write-story-page',
      });
    }
    environment.DENDRITE_USAGE_CHARGING_ENABLED = 'true';
    const { createSubmitNewPageStartup } = await import(
      '../../src/cloud/submit-new-page/startup.js'
    );
    createSubmitNewPageStartup(permission);
    expect(
      createSubmitNewPageRuntime.mock.calls[1][1].hashUsageRequest('payload')
    ).toBe('digest');
    expect(crypto.createHash).toHaveBeenCalledWith('sha256');
    expect(crypto.update).toHaveBeenCalledWith('payload');
    expect(crypto.digest).toHaveBeenCalledWith('hex');
  });
});

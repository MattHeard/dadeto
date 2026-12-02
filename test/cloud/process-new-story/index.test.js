import { describe, expect, it, jest } from '@jest/globals';

describe('process-new-story entry point', () => {
  it('initializes Firestore with startup permission and does not retain it', async () => {
    const startupPermission = Object.freeze({ startup: true });
    const database = { database: true };
    const initializeApp = jest.fn(() => ({ app: true }));
    const getFirestoreInstance = jest.fn(() => database);
    const createProcessNewStoryHandle = jest.fn(() => ({ handle: true }));
    const info = jest.fn();
    let mod;

    await jest.isolateModulesAsync(async () => {
      await jest.unstable_mockModule(
        'firebase-functions/logger',
        () => ({ info }),
        { virtual: true }
      );
      await jest.unstable_mockModule('firebase-admin/app', () => ({
        initializeApp,
      }));
      await jest.unstable_mockModule(
        '../../../src/cloud/process-new-story/process-new-story-gcf.js',
        () => ({
          functions: {},
          FieldValue: {},
          getFirestoreInstance,
          createFirebaseAppManager: jest.fn(initializer => ({
            ensureFirebaseApp: jest.fn(permission => initializer(permission)),
          })),
        })
      );
      await jest.unstable_mockModule(
        '../../../src/cloud/allow-effects.js',
        () => ({
          createEffectStartupBoundary: handler => handler(startupPermission),
          createEffectInvocationBoundary: handler => handler,
        })
      );
      await jest.unstable_mockModule(
        '../../../src/cloud/process-new-story/startup-effect-adapter.js',
        () => ({
          initializeFirebaseApp: (permission, initializer) => {
            expect(permission).toBe(startupPermission);
            return initializer(permission);
          },
        })
      );
      await jest.unstable_mockModule(
        '../../../src/cloud/process-new-page/effect-adapters.js',
        () => ({ createSubmissionBatch: jest.fn() })
      );
      await jest.unstable_mockModule(
        '../../../src/core/cloud/process-new-story/process-new-story-core.js',
        () => ({ createProcessNewStoryHandle })
      );
      mod = await import('../../../src/cloud/process-new-story/index.js');
    });

    expect(initializeApp).toHaveBeenCalledTimes(1);
    expect(getFirestoreInstance).toHaveBeenCalledTimes(1);
    const firestoreOptions = getFirestoreInstance.mock.calls[0][1];
    expect(firestoreOptions.ensureAppFn).toBeDefined();
    firestoreOptions.ensureAppFn(startupPermission);
    expect(initializeApp).toHaveBeenCalledTimes(1);

    const options = createProcessNewStoryHandle.mock.calls[0][0];
    expect(options.db).toBe(database);
    const correlationId = '00000000-0000-4000-8000-000000000001';
    const snapshot = {
      get: jest
        .fn()
        .mockReturnValueOnce(correlationId)
        .mockReturnValueOnce(undefined),
    };
    const handler = jest.fn().mockResolvedValue(null);
    const invoke = options.bindEffectInvocationBoundary(handler);
    await expect(invoke(startupPermission, snapshot, {})).resolves.toBeNull();
    await expect(invoke(startupPermission, snapshot, {})).resolves.toBeNull();
    expect(handler).toHaveBeenCalledTimes(2);
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith(
      'Dendrite shadow intent observation',
      expect.objectContaining({
        intentId: 'start-story',
        stage: 'process',
        correlationId,
        completed: true,
      })
    );
    expect(mod.handle).toEqual({ handle: true });
    expect(initializeApp).toHaveBeenCalledTimes(1);
  });
});

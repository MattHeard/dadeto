import { describe, expect, it, jest } from '@jest/globals';

describe('process-new-story entry point', () => {
  it('initializes Firestore with startup permission and does not retain it', async () => {
    const startupPermission = Object.freeze({ startup: true });
    const resolve = jest.fn();
    const funded = {
      id: 'story',
      get: key =>
        ({ fundedUsageAttemptId: 'attempt', fundedUsageOutcome: 'settled' })[
          key
        ],
    };
    const database = {
      collection: () => ({ doc: () => ({ get: async () => funded }) }),
    };
    const initializeApp = jest.fn(() => ({ app: true }));
    const getFirestoreInstance = jest.fn(() => database);
    const createProcessNewStoryHandle = jest.fn(() => ({ handle: true }));
    const info = jest.fn();
    const failure = new Error('commit failed');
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
        () => ({
          createSubmissionBatch: () => ({
            set: jest.fn(),
            update: jest.fn(),
            commit: async permission => {
              if (permission === failure) throw failure;
              return [];
            },
          }),
        })
      );
      await jest.unstable_mockModule(
        '../../../src/core/cloud/process-new-story/process-new-story-core.js',
        () => ({ createProcessNewStoryHandle })
      );
      await jest.unstable_mockModule(
        '../../../src/core/cloud/billing/dendrite-usage-funding.js',
        () => ({ createDendriteUsageFunding: () => ({ resolve }) })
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
    const legacyBatch = options.createBatch(database);
    await expect(legacyBatch.commit(startupPermission)).resolves.toEqual([]);
    expect(options.db).toBe(database);
    const correlationId = '00000000-0000-4000-8000-000000000001';
    const snapshot = {
      get: jest
        .fn()
        .mockImplementation(key =>
          key === 'shadowIntentId' ? correlationId : undefined
        ),
    };
    const handler = jest.fn().mockResolvedValue(null);
    const invoke = options.bindEffectInvocationBoundary(handler);
    await expect(invoke(startupPermission, snapshot, {})).resolves.toBeNull();
    await expect(invoke(startupPermission, snapshot, {})).resolves.toBeNull();
    expect(handler).toHaveBeenCalledTimes(2);
    expect(info).toHaveBeenCalledTimes(2);
    expect(info).toHaveBeenCalledWith(
      'Dendrite shadow intent observation',
      expect.objectContaining({
        intentId: 'start-story',
        stage: 'process',
        correlationId,
        completed: true,
      })
    );
    info.mockClear();
    const failingId = '00000000-0000-4000-8000-000000000002';
    const withBatch = options.bindEffectInvocationBoundary(
      async (permission, snapshot, { fail }) => {
        const batch = options.createBatch(database);
        batch.set(permission, {}, {});
        await Promise.resolve();
        if (fail) {
          batch.update(permission, {}, {});
          await batch.commit(permission);
          const unsuccessfulBatch = options.createBatch(database);
          unsuccessfulBatch.set(permission, {}, {});
          await unsuccessfulBatch.commit(failure);
        }
        await batch.commit(permission);
        return null;
      }
    );
    const results = await Promise.allSettled([
      withBatch(
        startupPermission,
        { get: key => (key === 'shadowIntentId' ? correlationId : undefined) },
        {}
      ),
      withBatch(
        startupPermission,
        { get: key => (key === 'shadowIntentId' ? failingId : undefined) },
        { fail: true }
      ),
    ]);
    expect(results).toEqual([
      { status: 'fulfilled', value: null },
      { status: 'rejected', reason: failure },
    ]);
    expect(info.mock.calls.map(([, observation]) => observation)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          correlationId,
          attemptedWrites: 1,
          confirmedWrites: 1,
        }),
        expect.objectContaining({
          correlationId: failingId,
          attemptedWrites: 3,
          confirmedWrites: 2,
          completed: false,
        }),
      ])
    );
    await invoke(startupPermission, funded, {});
    expect(resolve).toHaveBeenCalledWith('attempt', 'settled');
    expect(mod.handle).toEqual({ handle: true });
    expect(initializeApp).toHaveBeenCalledTimes(1);
  });
});

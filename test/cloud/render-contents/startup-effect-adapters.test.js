import { jest } from '@jest/globals';
import { createObservedContentsEffects } from '../../../src/core/cloud/render-contents/shadow.js';
import { createRenderContentsStartup } from '../../../src/cloud/render-contents/startup-effect-adapter.js';
import {
  contentsUsage,
  registerRenderContentsTriggers,
} from '../../../src/cloud/render-contents/trigger-effect-adapters.js';

test('composes initialized Firestore inside the startup capability boundary', () => {
  const ensureFirebaseApp = jest.fn();
  const db = {};
  const createEntrypoint = jest.fn((permission, options) => ({
    ...options,
    startupAllowEffects: permission,
  }));
  const getFirestoreInstance = jest.fn(() => db);
  const registerTriggers = jest.fn();

  const entrypoint = createRenderContentsStartup({
    ensureFirebaseApp,
    getFirestoreInstance,
    createEntrypoint,
    registerTriggers,
  });

  expect(ensureFirebaseApp).toHaveBeenCalledTimes(1);
  expect(ensureFirebaseApp).toHaveBeenCalledWith(
    entrypoint.startupAllowEffects
  );
  expect(getFirestoreInstance).toHaveBeenCalledWith(
    entrypoint.startupAllowEffects,
    {
      ensureAppFn: expect.any(Function),
    }
  );
  expect(entrypoint.db).toBe(db);
  expect(entrypoint.startupAllowEffects).toEqual(expect.any(Object));
  expect(Object.isFrozen(entrypoint.startupAllowEffects)).toBe(true);
  expect(entrypoint.registerRenderContentsTriggers).toBe(registerTriggers);
  expect(createEntrypoint).toHaveBeenCalledTimes(1);
});

test('registers Firestore and HTTP functions behind the startup adapter', () => {
  const permission = Object.freeze({ startup: true });
  const onCreate = jest.fn(() => 'firestore-handle');
  const onRequest = jest.fn(() => 'http-handle');
  const functions = {
    region: jest.fn(() => ({
      firestore: { document: jest.fn(() => ({ onCreate })) },
      https: { onRequest },
    })),
  };
  const createHandler = jest.fn();
  const requestHandler = jest.fn();

  const registered = registerRenderContentsTriggers(
    permission,
    functions,
    createHandler,
    requestHandler
  );

  expect(functions.region).toHaveBeenCalledWith('europe-west1');
  expect(onCreate).toHaveBeenCalledWith(createHandler);
  expect(onRequest).toHaveBeenCalledWith(requestHandler);
  expect(registered).toEqual({
    handle: 'firestore-handle',
    handleTrigger: 'http-handle',
  });
});

test('observes correlated story rebuild attempts and preserves trigger results', async () => {
  const onCreate = jest.fn();
  const functions = {
    region: () => ({
      firestore: { document: () => ({ onCreate }) },
      https: { onRequest: jest.fn() },
    }),
  };
  const error = new Error('render failed');
  const render = jest
    .fn()
    .mockResolvedValueOnce('rendered')
    .mockRejectedValueOnce(error)
    .mockResolvedValueOnce('legacy');
  const observe = jest.fn();
  const correlationId = '00000000-0000-4000-8000-000000000001';
  const snapshot = { get: jest.fn(() => correlationId) };
  registerRenderContentsTriggers({}, functions, render, jest.fn(), observe);
  const handle = onCreate.mock.calls[0][0];

  await expect(handle(snapshot)).resolves.toBe('rendered');
  await expect(handle(snapshot)).rejects.toBe(error);
  await expect(handle({ get: () => undefined })).resolves.toBe('legacy');

  expect(observe).toHaveBeenCalledTimes(2);
  const [success, failure] = observe.mock.calls.map(
    ([, observation]) => observation
  );
  expect(success).toMatchObject({ correlationId, completed: true });
  expect(failure).toMatchObject({ correlationId, completed: false });
  expect(failure.attemptId).not.toBe(success.attemptId);
});

test('keeps output meters isolated across overlapping index renders', async () => {
  const onCreate = jest.fn();
  const functions = {
    region: () => ({
      firestore: { document: () => ({ onCreate }) },
      https: { onRequest: jest.fn() },
    }),
  };
  const observe = jest.fn();
  const render = async (_snapshot, bytes) => {
    await Promise.resolve();
    const counts = contentsUsage.getStore();
    counts.objectsWritten++;
    counts.htmlBytesWritten += bytes;
  };
  registerRenderContentsTriggers({}, functions, render, jest.fn(), observe);
  const handle = onCreate.mock.calls[0][0];
  const snapshot = { get: () => '00000000-0000-4000-8000-000000000001' };

  await Promise.all([handle(snapshot, 17), handle(snapshot, 22)]);
  expect(
    observe.mock.calls.map(([, event]) => [
      event.objectsWritten,
      event.htmlBytesWritten,
    ])
  ).toEqual([
    [1, 17],
    [1, 22],
  ]);
  expect(contentsUsage.getStore()).toBeUndefined();
});

test('meters real index effects only within a correlated render', async () => {
  const save = jest.fn().mockResolvedValue('saved');
  const fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true });
  const effects = createObservedContentsEffects({
    contentsUsage,
    effectFetchFn: fetch,
    createSaveRenderedPage: () => save,
  });
  const savePage = effects.createSaveRenderedPage({}, 'bucket');
  const counts = {
    pointLookups: 0,
    queries: 0,
    documentsReturned: 0,
    objectsWritten: 0,
    htmlBytesWritten: 0,
    invalidationsAttempted: 0,
    invalidationsAccepted: 0,
  };

  await contentsUsage.run(counts, async () => {
    effects.observeRead('point', 0);
    effects.observeRead('query', 2);
    await expect(savePage({}, 'index.html', 'é', {})).resolves.toBe('saved');
    await expect(effects.effectFetchFn({}, 'first')).resolves.toEqual({
      ok: true,
    });
    await expect(effects.effectFetchFn({}, 'second')).resolves.toEqual({
      ok: false,
    });
  });

  effects.observeRead('query', 20);
  await savePage({}, 'direct.html', 'unattributed', {});
  await effects.effectFetchFn({}, 'direct');

  expect(counts).toEqual({
    pointLookups: 1,
    queries: 1,
    documentsReturned: 2,
    objectsWritten: 1,
    htmlBytesWritten: 2,
    invalidationsAttempted: 2,
    invalidationsAccepted: 1,
  });
});

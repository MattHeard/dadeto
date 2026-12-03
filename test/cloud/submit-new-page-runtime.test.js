import { jest } from '@jest/globals';
import { createAllowEffects } from '../../src/cloud/allow-effects.js';
import { createSubmitNewPageRuntime } from '../../src/cloud/submit-new-page/runtime.js';

test('initializes Firebase with the startup capability before resolving services', () => {
  const allowEffects = createAllowEffects();
  const db = { collection: jest.fn() };
  const auth = { verifyIdToken: jest.fn() };
  const initializeApp = jest.fn();
  const ensureFirebaseApp = jest.fn(initializeApp);
  const createFirebaseAppManager = jest.fn(() => ({ ensureFirebaseApp }));
  const ensureFirebaseInitialized = jest.fn((permission, ensure) => ensure());
  const createHandleSubmit = jest.fn(() => jest.fn());

  createSubmitNewPageRuntime(allowEffects, {
    createFirebaseAppManager,
    initializeApp,
    ensureFirebaseInitialized,
    getFirestoreInstance: jest.fn(() => db),
    getAuth: jest.fn(() => auth),
    createHandleSubmit,
    crypto: { randomUUID: jest.fn() },
    FieldValue: { serverTimestamp: jest.fn() },
    parseIncomingOption: jest.fn(),
    findExistingOption: jest.fn(),
    findExistingPage: jest.fn(),
  });

  expect(ensureFirebaseInitialized).toHaveBeenCalledWith(
    allowEffects,
    ensureFirebaseApp
  );
  expect(ensureFirebaseApp).toHaveBeenCalledTimes(1);
  expect(initializeApp).toHaveBeenCalledTimes(1);
  expect(createHandleSubmit).toHaveBeenCalledWith(
    expect.objectContaining({
      verifyIdToken: expect.any(Function),
      saveSubmission: expect.any(Function),
    })
  );
});

test('passes the page write through the submission observer', async () => {
  const permission = createAllowEffects();
  const set = jest.fn().mockResolvedValue('saved');
  const doc = jest.fn(() => ({ set }));
  const db = { collection: jest.fn(() => ({ doc })) };
  const createHandleSubmit = jest.fn(({ saveSubmission }) => saveSubmission);
  const save = createSubmitNewPageRuntime(permission, {
    createFirebaseAppManager: () => ({ ensureFirebaseApp: jest.fn() }),
    ensureFirebaseInitialized: jest.fn(),
    getFirestoreInstance: () => db,
    getAuth: () => ({}),
    createHandleSubmit,
    observeSubmission: write => (allowEffects, database, id, data) =>
      write(allowEffects, database, id, { ...data, shadowIntentId: 'fixture' }),
  });

  await expect(
    save(permission, 'submission', { content: 'page' })
  ).resolves.toBe('saved');
  expect(db.collection).toHaveBeenCalledWith('pageFormSubmissions');
  expect(doc).toHaveBeenCalledWith('submission');
  expect(set).toHaveBeenCalledWith({
    content: 'page',
    shadowIntentId: 'fixture',
  });
});

import { beforeEach, expect, jest, test } from '@jest/globals';

const defaultApp = { name: '[DEFAULT]' };
const getApps = jest.fn();
const initializeApp = jest.fn();
const getAuth = jest.fn();
const verifyIdToken = jest.fn();

jest.unstable_mockModule('firebase-admin/app', () => ({
  getApps,
  initializeApp,
}));
jest.unstable_mockModule('firebase-admin/auth', () => ({ getAuth }));

const { verifyBillingIdToken } = await import(
  '../../../src/cloud/billing/firebase-auth.js'
);

beforeEach(() => {
  jest.clearAllMocks();
  getAuth.mockReturnValue({ verifyIdToken });
  verifyIdToken.mockResolvedValue({ uid: 'billing-user' });
});

test('initializes the default app before verifying the first billing request', async () => {
  getApps.mockReturnValue([{ name: 'other-app' }]);
  initializeApp.mockReturnValue(defaultApp);

  await expect(verifyBillingIdToken('test-token')).resolves.toEqual({
    uid: 'billing-user',
  });
  expect(initializeApp).toHaveBeenCalledTimes(1);
  expect(getAuth).toHaveBeenCalledWith(defaultApp);
  expect(verifyIdToken).toHaveBeenCalledWith('test-token');
});

test('reuses the default app and propagates token verification failures', async () => {
  getApps.mockReturnValue([defaultApp]);
  verifyIdToken.mockRejectedValue(new Error('invalid token'));

  await expect(verifyBillingIdToken('bad-token')).rejects.toThrow(
    'invalid token'
  );
  expect(initializeApp).not.toHaveBeenCalled();
  expect(getAuth).toHaveBeenCalledWith(defaultApp);
});

import { jest } from '@jest/globals';
import { createVerifyAdmin } from '../../../../src/core/cloud/cloud-core.js';

describe('generate stats admin verification', () => {
  it('rejects a request without credentials', async () => {
    const sendUnauthorized = jest.fn();
    const verifier = createVerifyAdmin({
      verifyToken: jest.fn(),
      isAdminUid: jest.fn(),
      sendUnauthorized,
      sendForbidden: jest.fn(),
      logger: { warn: jest.fn() },
    });

    await expect(verifier({ headers: {} }, {})).resolves.toBe(false);
    expect(sendUnauthorized).toHaveBeenCalled();
  });
});

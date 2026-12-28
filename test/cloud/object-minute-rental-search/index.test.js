import { describe, expect, it, jest } from '@jest/globals';

/** Install isolated in-memory cloud service constructors. */
async function mockSearchServices() {
  await jest.unstable_mockModule('firebase-admin/app', () => ({
    initializeApp: jest.fn(() => ({ app: true })),
  }));
  await jest.unstable_mockModule('firebase-admin/firestore', () => ({
    getFirestore: jest.fn(() => ({ db: true })),
    FieldValue: {},
  }));
  await jest.unstable_mockModule('@google-cloud/storage', () => ({
    Storage: jest.fn(() => ({ storage: true })),
  }));
}

describe('object-minute rental search HTTP boundary', () => {
  it('exposes the search handler through the HTTP effect boundary', async () => {
    let mod;

    await jest.isolateModulesAsync(async () => {
      await mockSearchServices();
      mod = await import(
        '../../../src/cloud/object-minute-rental-search/index.js'
      );
    });

    const request = { method: 'OPTIONS' };
    const response = {
      json: jest.fn(),
      status: jest.fn(() => response),
    };
    await mod.handle(request, response);
    await mod.handle(request, response);

    expect(response.status).toHaveBeenCalledTimes(2);
    expect(response.status).toHaveBeenNthCalledWith(1, 204);
    expect(response.status).toHaveBeenNthCalledWith(2, 204);
    expect(response.json).toHaveBeenCalledTimes(2);
    expect(response.json).toHaveBeenNthCalledWith(1, {});
    expect(response.json).toHaveBeenNthCalledWith(2, {});
  });
});

it('selects the projection reader and passes a live clock to the search handler', async () => {
  const projection = jest.fn(() => ({ listForRunner: jest.fn() }));
  const handler = jest.fn(() => jest.fn());
  const env = jest.replaceProperty(process, 'env', {
    ...process.env,
    RUNNER_COMMITMENT_PROJECTION_ENABLED: 'true',
  });
  try {
    await jest.isolateModulesAsync(async () => {
      await mockSearchServices();
      await jest.unstable_mockModule(
        '../../../src/cloud/object-minute-rental-search/runner-commitment-projection-reader.js',
        () => ({ createFirestoreRunnerCommitmentProjectionReader: projection })
      );
      await jest.unstable_mockModule(
        '../../../src/core/object-minute-rental-search/search-http.js',
        () => ({ createSearchHttpHandler: handler })
      );
      await import('../../../src/cloud/object-minute-rental-search/index.js');
    });
    expect(projection).toHaveBeenCalledWith({ db: { db: true } });
    expect(handler.mock.calls[0][0].context.clock()).toBeInstanceOf(Date);
  } finally {
    env.restore();
  }
});

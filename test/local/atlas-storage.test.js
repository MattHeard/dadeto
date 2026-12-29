import { expect, jest, test } from '@jest/globals';
import { createAtlasStorage } from '../../src/logic/core/local/atlas-storage.js';
import { createBundleFiles } from '../../src/local/interpretability/atlas-bundle-files.js';

/**
 * @param {object} overrides Injected file and clock operations.
 * @returns {object} Storage with observable operations.
 */
function fixture(overrides = {}) {
  const io = {
    bundlePath: 'bundle',
    pathModule: {
      resolve: name => `/data/${name}`,
      dirname: path => path.slice(0, path.lastIndexOf('/')),
    },
    mkdirImpl: jest.fn(async () => {}),
    readFileImpl: jest.fn(async () => 'original'),
    writeFileImpl: jest.fn(async () => {}),
    renameImpl: jest.fn(async () => {}),
    rmImpl: jest.fn(async () => {}),
    randomIdImpl: () => 'id',
    ...overrides,
  };
  const ops = {
    digest: text => `digest-${text}`,
    importBundle: jest.fn(json => ({ valid: true, bundle: { json } })),
    appendDesign: jest.fn((bundle, design) => ({
      valid: true,
      bundle: { ...bundle, design },
    })),
    exportBundle: jest.fn(bundle => ({
      valid: true,
      json: JSON.stringify(bundle),
    })),
  };
  return { storage: createAtlasStorage(createBundleFiles(io), ops), io, ops };
}

test('consumes only the saving permission and writes an exclusive temporary file', async () => {
  const { storage, io, ops } = fixture();
  const permission = {};
  expect(Object.isFrozen(storage)).toBe(true);
  await expect(storage.loadBundle(permission)).resolves.toBe('original');
  await expect(storage.saveBundle({}, 'changed')).resolves.toEqual({
    ok: false,
    error: 'bundle-read-required',
  });
  expect(io.mkdirImpl).not.toHaveBeenCalled();
  await expect(storage.saveBundle(permission, 'changed')).resolves.toEqual({
    ok: true,
  });
  expect(io.readFileImpl.mock.calls).toEqual([
    ['/data/bundle', 'utf8'],
    ['/data/bundle', 'utf8'],
  ]);
  expect(io.mkdirImpl.mock.calls).toEqual([
    ['/data', { mode: 0o700, recursive: true }],
    ['/data/bundle.lock', { mode: 0o700 }],
  ]);
  expect(ops.importBundle).toHaveBeenCalledWith('changed');
  expect(io.writeFileImpl).toHaveBeenCalledWith(
    '/data/bundle.id.tmp',
    'changed',
    { encoding: 'utf8', flag: 'wx', mode: 0o600 }
  );
  expect(io.renameImpl).toHaveBeenCalledWith(
    '/data/bundle.id.tmp',
    '/data/bundle'
  );
  expect(io.rmImpl.mock.calls).toEqual([
    ['/data/bundle.id.tmp', { force: true }],
    ['/data/bundle.lock', { recursive: true, force: true }],
  ]);
  await expect(storage.saveBundle(permission, 'changed')).resolves.toEqual({
    ok: false,
    error: 'bundle-read-required',
  });
});

test('rejects stale reads and invalid replacements, cleaning up after failed rename', async () => {
  const { storage, io, ops } = fixture();
  const permission = {};
  await storage.loadBundle(permission);
  io.readFileImpl.mockResolvedValueOnce('other');
  await expect(storage.saveBundle(permission, 'new')).resolves.toEqual({
    ok: false,
    error: 'bundle-write-conflict',
  });
  expect(ops.importBundle).not.toHaveBeenCalled();
  ops.importBundle.mockReturnValueOnce({ valid: false, errors: [] });
  await expect(storage.saveBundle(permission, 'new')).resolves.toEqual({
    ok: false,
    error: 'invalid-research-bundle',
  });
  expect(io.writeFileImpl).not.toHaveBeenCalled();
  io.renameImpl.mockRejectedValueOnce(new Error('rename failed'));
  await expect(storage.saveBundle(permission, 'new')).rejects.toThrow(
    'rename failed'
  );
  expect(io.rmImpl.mock.calls.slice(-2)).toEqual([
    ['/data/bundle.id.tmp', { force: true }],
    ['/data/bundle.lock', { recursive: true, force: true }],
  ]);
  await storage.saveBundle(permission, 'new');
});

test.each(['importBundle', 'appendDesign', 'exportBundle'])(
  'returns %s refusal without writing',
  async stage => {
    const { storage, io, ops } = fixture();
    const refusal = { valid: false, errors: [{ code: stage }] };
    ops[stage].mockReturnValueOnce(refusal);
    await expect(storage.submitExperimentDesign({}, {})).resolves.toBe(refusal);
    expect(io.writeFileImpl).not.toHaveBeenCalled();
    expect(io.rmImpl).toHaveBeenCalledWith('/data/bundle.lock', {
      recursive: true,
      force: true,
    });
  }
);

const busy = Object.assign(new Error('busy'), { code: 'EEXIST' });

test('retries a busy lock and submits against the current bundle', async () => {
  const sleepImpl = jest.fn(async () => {});
  const { storage, io } = fixture({ sleepImpl });
  io.mkdirImpl.mockResolvedValueOnce().mockRejectedValueOnce(busy);
  const design = { id: 'a' };
  const json = JSON.stringify({ json: 'original', design });
  await expect(storage.submitExperimentDesign({}, design)).resolves.toEqual({
    valid: true,
    json,
  });
  expect(sleepImpl.mock.calls).toEqual([[25]]);
  expect(io.mkdirImpl).toHaveBeenCalledTimes(3);
  expect(io.writeFileImpl.mock.calls[0][1]).toBe(json);
});

test.each([
  [undefined, 5000],
  [7, 7],
])('times out at the exact lock deadline %p', async (lockTimeoutMs, limit) => {
  const nowImpl = jest
    .fn()
    .mockReturnValueOnce(10)
    .mockReturnValueOnce(10 + limit - 1)
    .mockReturnValueOnce(10 + limit);
  const sleepImpl = jest.fn(async () => {});
  const { storage, io } = fixture({
    nowImpl,
    sleepImpl,
    lockTimeoutMs,
    retryDelayMs: 3,
  });
  io.mkdirImpl
    .mockResolvedValueOnce()
    .mockRejectedValueOnce(busy)
    .mockRejectedValueOnce(busy);
  await expect(storage.submitExperimentDesign({}, {})).rejects.toMatchObject({
    code: 'bundle-storage-lock-timeout',
    message: 'bundle-storage-lock-timeout',
  });
  expect(sleepImpl.mock.calls).toEqual([[3]]);
  expect(io.rmImpl).not.toHaveBeenCalled();
});

test('uses the default delay when retrying and propagates unrelated lock errors', async () => {
  const { storage, io } = fixture({ retryDelayMs: 1 });
  io.mkdirImpl
    .mockResolvedValueOnce()
    .mockRejectedValueOnce(busy)
    .mockRejectedValueOnce(null);
  jest.useFakeTimers();
  try {
    const pending = storage
      .submitExperimentDesign({}, {})
      .catch(error => error);
    await jest.advanceTimersByTimeAsync(0);
    expect(io.mkdirImpl).toHaveBeenCalledTimes(2);
    expect(jest.getTimerCount()).toBe(1);
    await jest.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toBeNull();
    expect(io.mkdirImpl).toHaveBeenCalledTimes(3);
  } finally {
    jest.useRealTimers();
  }
});

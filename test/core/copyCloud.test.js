import path from 'node:path';
import { jest } from '@jest/globals';
import { createCopyCloudHandle } from '../../src/build/adapters/copy-cloud.js';

describe('createCopyCloudHandle', () => {
  test('builds and executes the cloud copy plan with injected adapters', async () => {
    const copied = [];
    const written = [];
    const logger = { info: jest.fn() };
    const handle = await createCopyCloudHandle({
      fileURLToPathFn: () => '/repo/src/build/adapters/copy-cloud.js',
      dirnameFn: path.dirname,
      pathModule: path.posix,
      fsPromisesModule: {
        readdir: async () => [],
        mkdir: async () => undefined,
        copyFile: async (source, target) => copied.push({ source, target }),
        readFile: async () =>
          "../create-db.js ../cloud-core.js ../allow-effects.js '../index.js' '../../index.js' '../../core/index.js' '../other/index.js' '../logic/core/build/process-utils.js' './browser/validation.js'",
        writeFile: async (filePath, contents) =>
          written.push({ filePath, contents }),
      },
      logger,
    });

    expect(written).toContainEqual({
      filePath: '/repo/infra/cloud-functions/submit-new-story/commonCore.js',
      contents: expect.stringContaining(
        "'./logic/core/build/process-utils.js' './core/browser/validation.js'"
      ),
    });
    expect(handle).toBeUndefined();
    expect(written).toContainEqual({
      filePath:
        '/repo/infra/cloud-functions/payment-webhook/startup-effect-adapter.js',
      contents: expect.stringContaining('./cloud/create-db.js '),
    });
    expect(written).toContainEqual({
      filePath: '/repo/infra/cloud-functions/submit-new-story/cloud-core.js',
      contents: expect.stringContaining(
        "'./commonCore.js' './commonCore.js' './commonCore.js' '../other/index.js'"
      ),
    });
    for (const file of ['auth-helpers.js', 'submit-shared.js']) {
      expect(written).toContainEqual({
        filePath: `/repo/infra/cloud-functions/submit-new-story/${file}`,
        contents: expect.stringContaining("'./commonCore.js' '../../index.js'"),
      });
    }
    expect(copied.length).toBeGreaterThan(20);
    expect(copied).toContainEqual({
      source: '/repo/src/cloud/allow-effects.js',
      target: '/repo/infra/cloud-functions/submit-new-story/allow-effects.js',
    });
    expect(copied).toContainEqual({
      source: '/repo/src/cloud/allow-effects.js',
      target: '/repo/infra/cloud-functions/submit-new-page/allow-effects.js',
    });
    expect(copied).toContainEqual({
      source: '/repo/src/browser/allow-effects.js',
      target: '/repo/infra/allow-effects.js',
    });
    expect(copied).toContainEqual({
      source: '/repo/src/adapters/allow-effects.js',
      target:
        '/repo/infra/cloud-functions/submit-new-story/adapters/allow-effects.js',
    });
    for (const functionName of [
      'generate-stats',
      'render-contents',
      'render-variant',
    ]) {
      expect(copied).toContainEqual({
        source: '/repo/src/core/google-auth-status-asset-version.js',
        target: `/repo/infra/cloud-functions/${functionName}/core/google-auth-status-asset-version.js`,
      });
    }
    expect(
      written.some(({ contents }) => contents.includes('./allow-effects.js'))
    ).toBe(true);
    expect(
      written
        .filter(
          ({ filePath }) =>
            filePath === '/repo/infra/cloud-functions/submit-new-story/index.js'
        )
        .some(({ contents }) => contents.includes('../allow-effects.js'))
    ).toBe(false);
    expect(written.length).toBeGreaterThan(0);
    expect(logger.info).toHaveBeenCalled();
  });

  test('does not emit output when no logger is injected', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await createCopyCloudHandle({
        fileURLToPathFn: () => '/repo/src/build/adapters/copy-cloud.js',
        dirnameFn: path.dirname,
        pathModule: path.posix,
        fsPromisesModule: {
          readdir: async () => [],
          mkdir: async () => undefined,
          copyFile: async () => {},
          readFile: async () => '../cloud-core.js',
          writeFile: async () => {},
        },
      });
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});

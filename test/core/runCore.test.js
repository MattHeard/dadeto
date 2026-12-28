import { jest } from '@jest/globals';

const runCopyWorkflow = jest.fn();
const createCopyCoreMock = jest.fn(() => ({ runCopyWorkflow }));

jest.unstable_mockModule('../../src/logic/core/build/blog.js', () => ({
  createCopyCore: createCopyCoreMock,
}));

const { createCopyCore } = await import('../../src/build/adapters/static-copy.js');

test('adapts the site bindings without touching the filesystem at startup', () => {
  const deps = {
    projectRoot: '/project',
    srcDir: '/project/src',
    publicDir: '/project/public',
    createFsAdapters: jest.fn(),
    createPathAdapters: jest.fn(),
    console: { log: jest.fn(), warn: jest.fn() },
  };
  createCopyCore(deps).runCopyWorkflow();
  expect(createCopyCoreMock).toHaveBeenCalledTimes(1);
  expect(runCopyWorkflow).toHaveBeenCalledTimes(1);
  const [bindings] = createCopyCoreMock.mock.calls[0];
  expect(bindings.console).toBe(deps.console);
  expect(bindings.projectRoot).toBe(deps.projectRoot);
  expect(bindings.srcDir).toBe(deps.srcDir);
  expect(bindings.publicDir).toBe(deps.publicDir);
  expect(deps.createFsAdapters).not.toHaveBeenCalled();
  bindings.createFsAdapters();
  bindings.createPathAdapters();
  expect(deps.createFsAdapters).toHaveBeenCalledTimes(1);
  expect(deps.createPathAdapters).toHaveBeenCalledTimes(1);
});

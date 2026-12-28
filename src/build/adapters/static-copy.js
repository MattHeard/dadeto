import { createCopyCore as createWorkflow } from '../../logic/core/build/blog.js';

/** @typedef {Parameters<typeof createWorkflow>[0]} CopyDependencies */

/**
 * Resolve optional platform bindings only when the site copy actually runs.
 * @param {Omit<CopyDependencies,'createFsAdapters'|'console'> & Partial<Pick<CopyDependencies,'createFsAdapters'|'console'>>} options Build bindings.
 * @returns {ReturnType<typeof createWorkflow>} Typed copy helpers.
 */
export function createCopyCore(options) {
  return createWorkflow({
    projectRoot: options.projectRoot,
    srcDir: options.srcDir,
    publicDir: options.publicDir,
    createPathAdapters: () => options.createPathAdapters(),
    get console() {
      return options.console || console;
    },
    createFsAdapters() {
      if (typeof options.createFsAdapters !== 'function') {
        throw new Error(
          'Missing createFsAdapters dependency for copy workflow.'
        );
      }
      return options.createFsAdapters();
    },
  });
}

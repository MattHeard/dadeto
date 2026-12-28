import { runCloudCopy } from '../../logic/core/build/copy-cloud.js';
import { parseCopyPlan } from '../../logic/boundary/build/copy-plan.js';

/**
 * Only absent optional files are expected while rewriting imports.
 * @param {unknown} error Original platform failure.
 * @returns {void} Propagates all other failures unchanged.
 */
function handleOptionalFileError(error) {
  if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ENOENT') {
    throw error;
  }
}

/**
 * Bind repository location, plan parsing and filesystem error handling.
 * @param {typeof runCloudCopy} run Cloud workflow.
 * @returns {(deps:Parameters<typeof runCloudCopy>[0])=>Promise<void>} Bound workflow.
 */
export function bindCloudCopy(run) {
  return deps =>
    run(deps, import.meta.url, parseCopyPlan, handleOptionalFileError);
}

export const createCopyCloudHandle = bindCloudCopy(runCloudCopy);

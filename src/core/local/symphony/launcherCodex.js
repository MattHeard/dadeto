import {
  buildResolveArgs,
  buildExitPayload,
  symphonyExitLabel,
} from '../../../logic/core/local/launcher.js';
import { createDetachedProcessLauncher } from '../process-launcher.js';

/**
 * Create the Codex-backed Ralph launcher used by the Symphony runner.
 * @param {{
 *   command: string,
 *   args?: string[],
 *   cwd?: string,
 *   logDir?: string,
 *   logDirSuffix?: string,
 *   mkdirImpl?: (permission: import('../../../../types/allow-effects').AllowEffects, dirPath: string, options: { recursive: boolean }) => Promise<void>,
 *   openImpl?: (permission: import('../../../../types/allow-effects').AllowEffects, filePath: string, flags: 'a') => Promise<{ fd: number, close?: () => Promise<void> | void }>,
 *   spawnImpl?: (permission: import('../../../../types/allow-effects').AllowEffects, command: string, args: string[], options: object) => { pid?: number, once: (event: string, listener: (code: number | null, signal: string | null) => void) => void, unref: () => void },
 *   bindEffectBoundary: import('../../../../types/allow-effects').AllowEffectsBoundary
 * }} options Launcher options and dependency overrides.
 * @returns {{
 *   launchRunner: (payload: {
 *     repoRoot: string,
 *     beadId: string,
 *     beadTitle?: string | null,
 *     runId: string,
 *     onExit?: (options: {
 *       runId: string,
 *       beadId: string,
 *       beadTitle: string | null,
 *       exitCode: number | null,
 *       signal: string | null
 *     }) => unknown
 *   }) => Promise<{
 *     launcherKind: string,
 *     command: string,
 *     args: string[],
 *     pid: number | null,
 *     stdoutPath: string,
 *     stderrPath: string
 *   }>
 * }} Local Codex-backed Ralph launcher.
 */
export function createCodexRalphLauncher(options) {
  return {
    launchRunner: launchCodexRunner.bind(null, options),
  };
}

/**
 * Build a fresh detached launcher for each run using the current options.
 * @param {Parameters<typeof createCodexRalphLauncher>[0]} options Launcher options reference.
 * @param {Parameters<ReturnType<typeof createCodexRalphLauncher>['launchRunner']>[0]} payload Run payload.
 * @returns {ReturnType<ReturnType<typeof createCodexRalphLauncher>['launchRunner']>} Launch completion.
 */
async function launchCodexRunner(options, payload) {
  const launchPayload =
    /** @type {Parameters<ReturnType<typeof createDetachedProcessLauncher>['launch']>[0]} */ (
      /** @type {unknown} */ (payload)
    );
  return createDetachedProcessLauncher(
    /** @type {Parameters<typeof createDetachedProcessLauncher>[0]} */ (
      /** @type {unknown} */ ({
        ...options,
        logDirSuffix: 'symphony',
        closeErrorLabel: 'Failed to close run log handle:',
        exitErrorLabel: symphonyExitLabel,
        resolveArgs:
          /** @type {(payload: Record<string, unknown>) => string[]} */ (
            payload =>
              buildResolveArgs(
                options,
                /** @type {{ beadId: string, beadTitle?: string | null, runId: string }} */ (
                  payload
                )
              )
          ),
        buildExitPayload,
      })
    )
  ).launch(launchPayload);
}

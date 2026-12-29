import {
  buildResolveArgs,
  buildExitPayload,
  symphonyExitLabel,
} from './launcher.js';

/**
 * @typedef {{
 *   repoRoot: string,
 *   beadId: string,
 *   beadTitle?: string | null,
 *   runId: string,
 *   onExit?: (result: ReturnType<typeof buildExitPayload>) => unknown
 * }} RalphRun
 */

/**
 * @typedef {{
 *   launcherKind: string,
 *   command: string,
 *   args: string[],
 *   pid: number | null,
 *   stdoutPath: string,
 *   stderrPath: string
 * }} LaunchResult
 */

/**
 * Read the current options on each run, even when launchRunner is detached.
 * @template {{command: string, args?: string[]}} Options
 * @param {Options} options Command and injected process dependencies.
 * @param {(config: Options & {
 *   logDirSuffix: string,
 *   closeErrorLabel: string,
 *   exitErrorLabel: typeof symphonyExitLabel,
 *   resolveArgs: (run: RalphRun) => string[],
 *   buildExitPayload: typeof buildExitPayload
 * }) => { launch: (run: RalphRun) => Promise<LaunchResult> }} createLauncher Detached launcher factory.
 * @returns {{ launchRunner: (run: RalphRun) => Promise<LaunchResult> }} Ralph launcher.
 */
export function createCodexRalphLauncher(options, createLauncher) {
  return {
    async launchRunner(payload) {
      return createLauncher({
        ...options,
        logDirSuffix: 'symphony',
        closeErrorLabel: 'Failed to close run log handle:',
        exitErrorLabel: symphonyExitLabel,
        resolveArgs: run => buildResolveArgs(options, run),
        buildExitPayload,
      }).launch(payload);
    },
  };
}

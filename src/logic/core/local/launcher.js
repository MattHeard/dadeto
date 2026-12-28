// Keep Ralph launches cheap and bounded while still allowing a single bead loop
// to edit files and run local checks inside the repo workspace.
export const DEFAULT_CODEX_ARGS = [
  'exec',
  '--skip-git-repo-check',
  '--model',
  'gpt-5.4-mini',
  '--sandbox',
  'workspace-write',
];

export const DEFAULT_CODEX_RALPH_ARGS = [...DEFAULT_CODEX_ARGS];

/**
 * @param {{ beadId: string, beadTitle?: string | null, runId: string }} payload Ralph launch payload.
 * @returns {string} Prompt passed to the Codex runner session.
 */
function buildRalphPrompt(payload) {
  const lines = [
    'you are ralph',
    'run exactly one bounded bead loop as the repo runner',
    'keep terminal usage terse and evidence-driven',
    'prefer focused rg/sed reads over broad scans or large file dumps',
    'if blocked or partial, leave bead evidence and stop instead of widening scope',
    `pop ${payload.beadId}`,
  ];
  if (payload.beadTitle) {
    lines.push(`bead title: ${payload.beadTitle}`);
  }
  lines.push(`run id: ${payload.runId}`);

  return lines.join('\n');
}

/**
 * @param {Record<string, unknown>} payload Runner exit payload.
 * @returns {string} Error label.
 */
export function symphonyExitLabel(payload) {
  return `Failed to handle Symphony runner exit for ${payload.runId}:`;
}

/**
 * @param {{ args?: string[] }} options Launcher options.
 * @param {{ beadId: string, beadTitle?: string | null, runId: string }} payload Runner launch payload.
 * @returns {string[]} Command arguments.
 */
export function buildResolveArgs(options, payload) {
  return [...(options.args ?? []), buildRalphPrompt(payload)];
}

/**
 * @param {{ beadId: string, beadTitle?: string | null, runId: string }} payload Runner payload.
 * @param {{ runId: string, exitCode: number | null, signal: string | null }} input Process result payload.
 * @returns {{
 *   runId: string,
 *   beadId: string,
 *   beadTitle: string | null,
 *   exitCode: number | null,
 *   signal: string | null
 * }} Exit payload.
 */
export function buildExitPayload(payload, input) {
  const { runId, exitCode, signal } = input;
  return {
    runId,
    beadId: payload.beadId,
    beadTitle: payload.beadTitle ?? null,
    exitCode,
    signal,
  };
}

/**
 * @param {Record<string, unknown>} payload Launcher exit payload.
 * @returns {string} Error label.
 */
function notionExitLabel(payload) {
  return `Failed to handle Notion Codex exit for ${payload.runId}:`;
}

/** Fixed launch settings for Notion polling workers. */
export const notionLaunchPolicy = Object.freeze({
  logDirSuffix: 'notion-codex',
  closeErrorLabel: 'Failed to close Notion Codex run log handle:',
  exitErrorLabel: notionExitLabel,
  resolveArgs: undefined,
});

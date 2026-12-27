import { reportFailuresAndMaybeLogSuccess } from '../../../core/commonCore.js';
const CONFIG_PATH = 'src/build/entrypoint-patterns.json';
/** @typedef {{shebang:boolean, logicImports:number, environmentImports:number, declaration:boolean, directExecution:boolean}} EntrypointEvidence */

/**
 * Create the command handler for the build entrypoint pattern check.
 * @param {{
 *   readJson: (filePath: string) => { entrypoints: string[] },
 *   readEvidence: (filePath: string) => EntrypointEvidence,
 *   output: { error: (line: string) => void, log: (line: string) => void },
 *   setExitCode: (exitCode: number) => void,
 * }} deps Command dependencies.
 * @returns {() => void} Handler that validates configured build entrypoints.
 */
export function createBuildEntrypointPatternHandle({
  readJson,
  readEvidence,
  output,
  setExitCode,
}) {
  return checkBuildEntrypoints.bind(
    null,
    readJson,
    readEvidence,
    output,
    setExitCode
  );
}

/**
 * Evaluate and report the current configured build entrypoints.
 * @param {(filePath: string) => { entrypoints: string[] }} readJson Configuration reader.
 * @param {(filePath: string) => EntrypointEvidence} readEvidence Source reader.
 * @param {{ error: (line: string) => void, log: (line: string) => void }} output Gate output.
 * @param {(exitCode: number) => void} setExitCode Exit status setter.
 * @returns {void}
 */
function checkBuildEntrypoints(readJson, readEvidence, output, setExitCode) {
  const entrypoints = readJson(CONFIG_PATH).entrypoints;
  const failures = getBuildEntrypointPatternFailures({
    entrypoints,
    readEvidence,
  });
  reportFailuresAndMaybeLogSuccess({
    failures,
    output,
    setExitCode,
    successMessage: `Checked ${entrypoints.length} build entrypoints for the object-passing pattern.`,
  });
}

/**
 * Get build entrypoint pattern failures.
 * @param {{
 *   entrypoints: string[],
 *   readEvidence: (filePath: string) => EntrypointEvidence,
 * }} options Entrypoint check options.
 * @returns {string[]} Failure lines.
 */
export function getBuildEntrypointPatternFailures({
  entrypoints,
  readEvidence,
}) {
  return entrypoints.flatMap(filePath =>
    getFilePatternFailures(filePath, readEvidence(filePath))
  );
}

/**
 * Apply build policy in diagnostic order.
 * @param {string} filePath Entrypoint file path.
 * @param {EntrypointEvidence} evidence Parsed source features.
 * @returns {string[]} Failure lines.
 */
function getFilePatternFailures(filePath, evidence) {
  return [
    createValidationFailure(filePath, evidence.shebang, 'missing shebang'),
    createValidationFailure(
      filePath,
      evidence.logicImports === 1 && evidence.environmentImports >= 1,
      'imports are not in the expected env/core split'
    ),
    createValidationFailure(
      filePath,
      !evidence.declaration,
      'top-level functions are not allowed'
    ),
    createValidationFailure(
      filePath,
      evidence.directExecution,
      'required direct execution pattern snippets are missing'
    ),
  ].flat();
}
/**
 * Return a single-line validation failure when a check does not pass.
 * @param {string} filePath Entrypoint file path.
 * @param {boolean} passed Whether the validation passed.
 * @param {string} message Failure message suffix.
 * @returns {string[]} Either an empty list or one failure line.
 */
function createValidationFailure(filePath, passed, message) {
  if (passed) {
    return [];
  }

  return [`${filePath}: ${message}`];
}

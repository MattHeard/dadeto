/** @typedef {{valid: false, errors: {code: string}[]}} Rejection */
/** @typedef {{valid: true, markdown: string} | Rejection} Report */
/** @typedef {{valid: true, analysis: Record<string, unknown>}} Analysis */
/** @typedef {{exitCode: 0 | 1 | 2, text: string}} CommandOutput */

/**
 * @param {string} label Failed report stage.
 * @param {Rejection} rejection Stable validation errors.
 * @returns {CommandOutput} Diagnostic without input contents.
 */
function failure(label, rejection) {
  const codes = rejection.errors.map(error => error.code).join(', ');
  return { exitCode: 1, text: `${label}: ${codes}.\n` };
}

/**
 * @param {Report} result Accuracy renderer result.
 * @returns {CommandOutput} Markdown or diagnostic.
 */
export function accuracyOutput(result) {
  return result.valid
    ? { exitCode: 0, text: result.markdown }
    : failure('Invalid accuracy report', result);
}

/**
 * @param {Analysis | Rejection} result Locked pair analysis result.
 * @param {(analysis: Analysis) => Report} render Render successful analysis only.
 * @returns {CommandOutput} Markdown or stage-specific diagnostic.
 */
export function coverageCostOutput(result, render) {
  if (!result.valid) {
    return failure('Invalid locked pair input', result);
  }
  const report = render(result);
  return report.valid
    ? { exitCode: 0, text: report.markdown }
    : failure('Could not render coverage-cost report', report);
}

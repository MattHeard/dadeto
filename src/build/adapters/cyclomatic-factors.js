import { parseCandidates } from '../../logic/boundary/build/cyclomatic-factors.js';
import { describeFactors } from '../../logic/core/build/cyclomatic-factors.js';
/**
 * Build the cyclomatic factor adapter handle.
 * @param {{
 *   parser: { parse: (code: string, options: object) => unknown },
 *   readInput: () => Promise<string>,
 *   stdout: { write: (output: string) => void },
 * }} deps Runtime dependencies.
 * @returns {{
 *   describeCyclomaticFactors: (code: string) => string[],
 *   runFromCli: () => Promise<void>,
 * }} Cyclomatic factor handle.
 */
export function createCyclomaticFactorsHandle(deps) {
  /** @param {string} code Source to analyze. */
  function describeCyclomaticFactors(code) {
    const parsed = parseCandidates(code, deps.parser);
    if (!parsed.ok) throw parsed.error;
    return describeFactors(parsed.candidates);
  }
  return {
    describeCyclomaticFactors,
    async runFromCli() {
      const output = describeCyclomaticFactors(await deps.readInput());
      deps.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
    },
  };
}

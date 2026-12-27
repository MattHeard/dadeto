import {
  parseProfile,
  parseArgs,
} from '../../logic/boundary/build/complexity-profile.js';
import {
  profileSource,
  compareComplexityProfiles,
  createRunFromCli,
} from '../../logic/core/build/complexity-profile.js';
export { compareComplexityProfiles };
/**
 * Build the complexity-profile adapter handle.
 * @param {{
 *   analyzer: Parameters<typeof profileSource>[0],
 *   readSource: (filePath: string) => string,
 *   stdout: { write: (output: string) => void },
 *   argv: string[],
 * }} deps Runtime dependencies.
 * @returns {{
 *   buildComplexityProfile: import('../../logic/core/build/complexity-profile.js').BuildComplexityProfile,
 *   compareComplexityProfiles: typeof compareComplexityProfiles,
 *   runFromCli: () => void,
 * }} Complexity-profile handle.
 */
export function createComplexityProfileHandle(deps) {
  /** @type {import('../../logic/core/build/complexity-profile.js').BuildComplexityProfile} */
  const buildComplexityProfile = (source, options = {}) => {
    const input = parseProfile(source, options);
    if (!input.ok) throw input.error;
    return profileSource(deps.analyzer, input);
  };
  return {
    buildComplexityProfile,
    compareComplexityProfiles,
    runFromCli: createRunFromCli({
      buildComplexityProfile,
      readSource: deps.readSource,
      stdout: deps.stdout,
      readArgs: () => {
        const args = parseArgs(deps.argv.slice(2));
        if (args instanceof Error) throw args;
        return args;
      },
    }),
  };
}

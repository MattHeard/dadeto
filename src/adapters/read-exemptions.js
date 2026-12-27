import { parseExemptions } from '../logic/boundary/scripts/exemptions.js';

/**
 * Read a repo-relative exemption baseline from disk.
 * @param {{ readFileSync: (filePath: string, encoding: 'utf8') => string, rootDir: string, configPath: string, pathModule: { resolve: (...segments: string[]) => string } }} deps Exemption-file dependencies.
 * @returns {Set<string>} Repo-relative file paths to suppress.
 */
export function readExemptions(deps) {
  try {
    const path = deps.pathModule.resolve(deps.rootDir, deps.configPath);
    return parseExemptions(deps.readFileSync(path, 'utf8'));
  } catch {
    return new Set();
  }
}

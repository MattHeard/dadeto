/**
 * Resolve the publication paths for a parsed manual name.
 * @param {string} name Canonical manual slug.
 * @returns {{source:string, target:string}} Repository and public paths.
 */
export function manualCopyPaths(name) {
  return {
    source: `docs/toys/${name}/manual.md`,
    target: `public/manuals/${name}.md`,
  };
}

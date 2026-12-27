/**
 * Decode a manual URL without permitting traversal or alternate extensions.
 * @param {string|{type?:string, src?:string}} entry Authored content.
 * @returns {{ok:true, name:string}|{ok:false, source:string}|null} Parsed name, rejected URL, or unrelated content.
 */
export function parseManualSource(entry) {
  if (typeof entry === 'string' || entry.type !== 'manual' || !entry.src) {
    return null;
  }
  const source = entry.src;
  const match = source.match(/^\/manuals\/([a-z0-9-]+)\.md$/);
  return match ? { ok: true, name: match[1] } : { ok: false, source };
}

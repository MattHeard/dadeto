/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {{valid: false, errors: Record<string, unknown>[]}} Refusal */
/** @typedef {{valid: true, json: string} | Refusal} ExportResult */
/** @typedef {{ok: true} | {ok: false, error: 'bundle-read-required'|'bundle-write-conflict'|'invalid-research-bundle'}} SaveResult */
/** @typedef {{loadBundle: (permission: AllowEffects) => Promise<string>, saveBundle: (permission: AllowEffects, json: string) => Promise<SaveResult>, submitExperimentDesign: (permission: AllowEffects, design: Record<string, unknown>) => Promise<ExportResult>}} AtlasStorage */
/** @typedef {import('../../../../types/atlas-storage').BundleFiles} BundleFiles */

/**
 * Each successful save consumes the caller's prior read. Design submissions
 * instead operate on the latest bundle while holding the same exclusive lock.
 * @template Bundle, Updated
 * @param {BundleFiles} files Serialized filesystem operations.
 * @param {{
 *   digest: (json: string) => string,
 *   importBundle: (json: string) => {valid: true, bundle: Bundle} | Refusal,
 *   appendDesign: (bundle: Bundle, design: Record<string, unknown>) => {valid: true, bundle: Updated} | Refusal,
 *   exportBundle: (bundle: Updated) => ExportResult
 * }} operations Bound bundle operations.
 * @returns {AtlasStorage} Permission-scoped bundle storage.
 */
export function createAtlasStorage(files, operations) {
  /** @type {WeakMap<AllowEffects, string>} */
  const loadedDigests = new WeakMap();
  return Object.freeze({
    loadBundle: async permission => {
      const json = await files.readCurrent();
      loadedDigests.set(permission, operations.digest(json));
      return json;
    },
    saveBundle: async (permission, json) => {
      const expectedDigest = loadedDigests.get(permission);
      if (!expectedDigest) return { ok: false, error: 'bundle-read-required' };
      return files.withLock(
        /** @returns {Promise<SaveResult>} Locked save outcome. */ async () => {
          const current = await files.readCurrent();
          if (operations.digest(current) !== expectedDigest) {
            return { ok: false, error: 'bundle-write-conflict' };
          }
          const imported = operations.importBundle(json);
          if (!imported.valid)
            return { ok: false, error: 'invalid-research-bundle' };
          await files.writeAtomically(json);
          loadedDigests.delete(permission);
          return { ok: true };
        }
      );
    },
    submitExperimentDesign: async (permission, design) => {
      void permission;
      return files.withLock(async () => {
        const current = await files.readCurrent();
        const imported = operations.importBundle(current);
        if (!imported.valid) return imported;
        const appended = operations.appendDesign(imported.bundle, design);
        if (!appended.valid) return appended;
        const exported = operations.exportBundle(appended.bundle);
        if (exported.valid) await files.writeAtomically(exported.json);
        return exported;
      });
    },
  });
}

/**
 * @param {'bundle-read-required'|'bundle-write-conflict'|'invalid-research-bundle'|'bundle-storage-lock-timeout'} code Stable storage failure.
 * @returns {Error & {code: string}} Machine-readable storage error.
 */
export function storageError(code) {
  return Object.assign(new Error(code), { code });
}

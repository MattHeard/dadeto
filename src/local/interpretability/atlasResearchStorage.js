import { createHash } from 'node:crypto';
import { createBundleFiles } from './atlas-bundle-files.js';
import {
  createAtlasStorage,
  storageError,
} from '../../logic/core/local/atlas-storage.js';
import {
  appendExperimentDesignV1,
  exportInterpretabilityResearchBundleV7,
  importInterpretabilityResearchBundleV2,
} from '../../core/interpretability/index.js';

export function createAtomicAtlasResearchStorage(options) {
  const { schemas, logic = {} } = options;
  const importBundle =
    logic.importBundleV2 ?? importInterpretabilityResearchBundleV2;
  const appendDesign = logic.appendDesignV1 ?? appendExperimentDesignV1;
  const exportBundle =
    logic.exportBundleV7 ?? exportInterpretabilityResearchBundleV7;
  const storage = createAtlasStorage(createBundleFiles(options), {
    digest:
      options.digestImpl ??
      (value => createHash('sha256').update(value).digest('hex')),
    importBundle: json => importBundle(json, schemas),
    appendDesign: (bundle, design) => appendDesign(bundle, design, schemas),
    exportBundle: bundle => exportBundle(bundle, schemas),
  });
  return Object.freeze({
    ...storage,
    async saveBundle(permission, json) {
      const result = await storage.saveBundle(permission, json);
      if (!result.ok) throw storageError(result.error);
    },
  });
}

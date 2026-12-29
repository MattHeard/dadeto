import { runJourney } from '../../logic/core/local/atlas-journey.js';
import {
  discoverResearchCandidatesV1,
  importInterpretabilityResearchBundleV2,
} from '../../core/interpretability/index.js';
import { proposeAlgZooEvidenceSensitiveExperimentDesignV1 } from '../../core/interpretability/experimentDesignProposal/index.js';
export function runAtlasResearchJourneyV1(
  bundle,
  { allowEffects, service, proposal }
) {
  return runJourney(
    allowEffects,
    {
      discover: query => discoverResearchCandidatesV1(bundle, query),
      readContextSnapshot: (...args) => service.readContextSnapshot(...args),
      proposeDesign:
        service.proposeDesign ??
        proposeAlgZooEvidenceSensitiveExperimentDesignV1,
      submitExperimentDesign: (...args) =>
        service.submitExperimentDesign(...args),
    },
    proposal
  );
}

export async function runStoredJourney(
  allowEffects,
  { storage, schemas, service, proposal }
) {
  const json = await storage.loadBundle(allowEffects);
  const imported = importInterpretabilityResearchBundleV2(json, schemas);
  if (!imported.valid) return imported;
  return runAtlasResearchJourneyV1(imported.bundle, {
    allowEffects,
    service,
    proposal,
  });
}

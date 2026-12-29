import { createHash, randomUUID } from 'node:crypto';
import { bindEffectBoundary } from '../allow-effects.js';
import { createAtomicAtlasResearchStorage } from './atlasResearchStorage.js';
import { journeyProposal } from '../../logic/core/local/atlas-journey.js';
import { parseAtlasResearchJourneyArgs } from '../../logic/boundary/local/atlas-journey.js';
import { runStoredJourney } from './atlas-journey-service.js';
import { createInterpretabilityResearchServiceV1 } from '../../core/interpretability/researchService.js';

const failure = code => ({ valid: false, errors: [{ code }], attempts: [] });

export async function runAtlasResearchJourneyCli(args, overrides = {}) {
  const parsed = parseAtlasResearchJourneyArgs(args);
  if (!parsed.valid) return { exitCode: 2, result: parsed };
  const {
    schemas,
    readFileImpl,
    createStorage = createAtomicAtlasResearchStorage,
    bindEffect = bindEffectBoundary,
    nowIso = () => new Date().toISOString(),
    randomId = () => `atlas-design-${randomUUID()}`,
    hashCanonicalSnapshot = value =>
      createHash('sha256').update(value).digest('hex'),
  } = overrides;
  if (!schemas) return { exitCode: 2, result: failure('schemas-required') };
  const storage = createStorage({
    bundlePath: parsed.options.bundle,
    schemas,
    ...(readFileImpl ? { readFileImpl } : {}),
  });
  const service = createInterpretabilityResearchServiceV1({
    storage,
    schemas,
    hashContextSnapshot: hashCanonicalSnapshot,
  });
  const proposal = journeyProposal(parsed.options, { nowIso, randomId });
  try {
    const result = await bindEffect(permission =>
      runStoredJourney(permission, { storage, schemas, service, proposal })
    );
    return { exitCode: result.valid ? 0 : 1, result };
  } catch {
    return { exitCode: 1, result: failure('atlas-journey-failed') };
  }
}

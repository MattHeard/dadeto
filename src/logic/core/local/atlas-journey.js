const MAX_CANDIDATE_PAGE = 100;
const MAX_CONTEXT_ITEMS = 1000;
const CONTEXT_PAGE_SIZE = 100;
const MAX_CONTEXT_PAGES = MAX_CONTEXT_ITEMS / CONTEXT_PAGE_SIZE;

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */

/** @typedef {import('../../../../types/atlas-journey').JourneyService} JourneyService */
/** @typedef {import('../../../../types/atlas-journey').Proposal} Proposal */
/** @typedef {import('../../../../types/atlas-journey').Refusal} Refusal */
/** @typedef {import('../../../../types/atlas-journey').Attempt} Attempt */

/**
 * @param {import('../../../../types/atlas-journey').JourneyOptions} options Parsed options.
 * @param {{nowIso: () => string, randomId: () => string}} defaults Local clock and ID providers.
 * @returns {Proposal} Attributed proposal.
 */
export function journeyProposal(options, defaults) {
  return {
    id: options.design_id ?? defaults.randomId(),
    authorId: options.author_id,
    createdAt: options.created_at ?? defaults.nowIso(),
    ...(options.agent_id ? { agentId: options.agent_id } : {}),
  };
}

/**
 * @param {AllowEffects} allowEffects Permission for this journey.
 * @param {JourneyService} service Bundle-specific operations.
 * @param {Proposal} proposal Plan attribution.
 * @returns {Promise<import('../../../../types/atlas-journey').JourneyResult>} Submission or refusal.
 */
export async function runJourney(allowEffects, service, proposal) {
  const discovery = service.discover({
    pageSize: MAX_CANDIDATE_PAGE,
  });
  if (!discovery.valid) return discovery;
  /** @type {Attempt[]} */
  const attempts = [];
  for (const candidate of discovery.candidates) {
    if (candidate.identityStatus !== 'resolved') {
      attempts.push({
        mechanismId: candidate.legacyMechanismId,
        code: 'unresolved-candidate-identity',
      });
      continue;
    }
    const snapshot = await readCompleteContext(
      service,
      allowEffects,
      candidate.legacyMechanismId
    );
    if (!snapshot.valid) {
      attempts.push({
        mechanismId: candidate.legacyMechanismId,
        code: snapshot.errors[0]?.code ?? 'context-unavailable',
      });
      continue;
    }
    const drafted = service.proposeDesign(candidate, snapshot, proposal);
    if (!drafted.valid) {
      attempts.push({
        mechanismId: candidate.legacyMechanismId,
        code: drafted.errors[0]?.code ?? 'design-refused',
      });
      continue;
    }
    let submission;
    try {
      submission = await service.submitExperimentDesign(
        allowEffects,
        drafted.design
      );
    } catch {
      return failure('design-submission-failed', attempts);
    }
    if (!submission.valid) {
      return {
        valid: false,
        errors: submission.errors,
        attempts,
      };
    }
    return {
      valid: true,
      candidate: {
        canonicalMechanismId: candidate.canonicalMechanismId,
        identityStatus: candidate.identityStatus,
        legacyMechanismId: candidate.legacyMechanismId,
        model: candidate.model,
      },
      context: {
        itemCount: snapshot.items.length,
        snapshotId: snapshot.snapshotId,
        warnings: snapshot.warnings,
      },
      design: drafted.design,
      submission: { valid: true, bundleVersion: 7 },
      discovery: { candidateCount: discovery.candidates.length },
    };
  }
  return failure(
    discovery.candidates.length === 0
      ? 'no-eligible-research-candidates'
      : 'no-evidence-sensitive-design',
    attempts
  );
}

/**
 * Read every page of a stable context snapshot without exceeding the bound.
 * @param {JourneyService} service Research service.
 * @param {AllowEffects} allowEffects Permission forwarded to bundle reads.
 * @param {string} mechanismId Discovered legacy mechanism identity.
 * @returns {Promise<import('../../../../types/atlas-journey').CompleteContext | Refusal>} Complete context or explicit refusal.
 */
async function readCompleteContext(service, allowEffects, mechanismId) {
  const query = {
    mechanismId,
    maxDepth: 4,
    pageSize: CONTEXT_PAGE_SIZE,
    maxItems: MAX_CONTEXT_ITEMS,
  };
  let first;
  try {
    first = await service.readContextSnapshot(allowEffects, query);
  } catch {
    return { valid: false, errors: [{ code: 'context-read-failed' }] };
  }
  if (!first.valid) return first;
  if (first.continuationCursor) {
    return {
      valid: false,
      errors: [{ code: 'context-exceeds-journey-bound' }],
    };
  }
  const items = [...first.items];
  let cursor = first.nextCursor;
  let pageCount = 1;
  while (cursor) {
    pageCount += 1;
    if (pageCount > MAX_CONTEXT_PAGES) {
      return {
        valid: false,
        errors: [{ code: 'context-page-limit-exceeded' }],
      };
    }
    let page;
    try {
      page = await service.readContextSnapshot(allowEffects, {
        ...query,
        cursor,
      });
    } catch {
      return { valid: false, errors: [{ code: 'context-read-failed' }] };
    }
    if (!page.valid) return page;
    if (
      page.snapshotId !== first.snapshotId ||
      page.mechanism.id !== mechanismId ||
      page.continuationCursor
    ) {
      return {
        valid: false,
        errors: [{ code: 'context-snapshot-incomplete' }],
      };
    }
    items.push(...page.items);
    cursor = page.nextCursor;
  }
  if (items.length !== first.totalItems) {
    return { valid: false, errors: [{ code: 'context-snapshot-incomplete' }] };
  }
  return {
    ...first,
    items,
    nextCursor: null,
    continuationCursor: null,
    contextStatus: 'complete',
  };
}

/**
 * Build a strict machine-readable error result.
 * @param {string} code Stable refusal code.
 * @param {Attempt[]} attempts Candidate-specific reasons.
 * @returns {Refusal} Refusal.
 */
function failure(code, attempts) {
  return { valid: false, errors: [{ code }], attempts };
}

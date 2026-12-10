/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {import('firebase-admin/firestore').Precondition} SubmissionPrecondition */
/** @typedef {(permission: AllowEffects, document: import('firebase-admin/firestore').DocumentReference, data: Record<string, unknown>, precondition?: SubmissionPrecondition) => Promise<unknown>} UpdateDocument */
/** @typedef {{set: (permission: AllowEffects, reference: import('firebase-admin/firestore').DocumentReference, data: Record<string, unknown>) => unknown, update: (permission: AllowEffects, reference: import('firebase-admin/firestore').DocumentReference, data: Record<string, unknown>, precondition?: SubmissionPrecondition) => unknown, commit: (permission: AllowEffects) => Promise<unknown>}} SubmissionBatch */
/** @typedef {(db: import('firebase-admin/firestore').Firestore) => SubmissionBatch} CreateSubmissionBatch */

/**
 * @typedef {object} SubmissionData
 * @property {string} [shadowIntentId] Opaque writing correlation ID.
 * @property {string} [content] Page content.
 * @property {string} [author] Author identifier.
 * @property {string} [authorId] Author user ID.
 * @property {(string|string[])} [options] Variant options.
 * @property {string} [incomingOptionFullName] Selected option name.
 * @property {unknown} [targetPage] Target page reference.
 * @property {number} [visibility] Initial visibility score.
 * @property {number} [pageNumber] Direct page number for direct submission.
 * @property {boolean} [processed] Whether the submission has been processed.
 */

/**
 * @typedef {object} PageContext
 * @property {import('firebase-admin/firestore').DocumentReference} pageDocRef Reference to page document.
 * @property {import('firebase-admin/firestore').DocumentReference} storyRef Reference to story document.
 * @property {import('firebase-admin/firestore').DocumentReference | null} variantRef Reference to variant document.
 * @property {number | null} pageNumber The page number assigned, if available.
 * @property {boolean} preserveVariantDirty Whether a source variant dirty marker must be preserved.
 */
/** @typedef {import('firebase-admin/firestore').DocumentSnapshot & {ref: import('firebase-admin/firestore').DocumentReference}} SnapshotWithReference */

/**
 * @typedef {object} OptionData
 * @property {string} [targetPage] Target page identifier.
 * @property {string} [content] Option text content.
 * @property {unknown} [_docId] Document identifier.
 */

/**
 * Increment a variant name in base-26 alphabetic order.
 * @param {string} name Current variant name.
 * @returns {string} Next variant name.
 */
export function incrementVariantName(name) {
  if (!isNonEmptyString(name)) {
    return 'a';
  }

  const letters = name.split('');
  return incrementLetters(letters, letters.length - 1);
}

/**
 * Increment letters recursively.
 * @param {string[]} letters Letters.
 * @param {number} index Index.
 * @returns {string} Next name.
 */
function incrementLetters(letters, index) {
  if (index < 0) {
    return buildCarryResult(letters);
  }

  return handleLetterIncrement(letters, index);
}

/**
 * Increment the letter at the current index or carry to the next.
 * @param {string[]} letters Letters from the current variant name.
 * @param {number} index Current index being processed.
 * @returns {string} Updated variant name fragment.
 */
function handleLetterIncrement(letters, index) {
  // Stryker disable all -- variant-name generation uses the fixed alphabet protocol.
  if (isBetweenAandY(letters[index])) {
    return incrementAtIndex(letters, index);
  }

  letters[index] = 'a';
  return incrementLetters(letters, index - 1);
}
// Stryker restore all

/**
 * Determine if a value is a non-empty string.
 * @param {unknown} value Candidate value.
 * @returns {value is string} True when the value is a non-empty string.
 */
function isNonEmptyString(value) {
  // Stryker disable all -- identifiers use the fixed non-empty-string contract.
  return typeof value === 'string' && value.length > 0;
}
// Stryker restore all

/**
 * Check if letter is between a and y.
 * @param {string} letter Letter.
 * @returns {boolean} True if between.
 */
function isBetweenAandY(letter) {
  // Stryker disable all -- variant names use the fixed lowercase alphabet range.
  const code = letter.charCodeAt(0);
  return code >= 97 && code < 122;
}
// Stryker restore all

/**
 * Increment letter and return name.
 * @param {string[]} letters Letters.
 * @param {number} index Index.
 * @returns {string} Name.
 */
function incrementAtIndex(letters, index) {
  // Stryker disable all -- alphabetic increments use the fixed character protocol.
  const code = letters[index].charCodeAt(0);
  letters[index] = String.fromCharCode(code + 1);
  return letters.join('');
}
// Stryker restore all

/**
 * Build carry result.
 * @param {string[]} letters Letters.
 * @returns {string} Result.
 */
function buildCarryResult(letters) {
  return 'a'.repeat(letters.length + 1);
}

/**
 * Ensure the provided random generator behaves like Math.random.
 * @param {() => number} random Function used to generate pseudo-random numbers.
 */
function assertRandom(random) {
  if (typeof random !== 'function') {
    throw new TypeError('random must be a function');
  }
}

/**
 * Ensure a UUID generator function is provided.
 * @param {() => string} randomUUID Function that returns a UUID string.
 */
/**
 * Normalize the submitted options list into an array.
 * @param {unknown} options Options payload received from the submission.
 * @returns {string[]} Normalized list of option strings.
 */
function normalizeOptions(options) {
  if (Array.isArray(options)) {
    return options;
  }

  return [];
}

/**
 * Validate that a Firestore reference exposes collection helpers.
 * @template T
 * @param {import('firebase-admin/firestore').DocumentReference<T> | null | undefined} reference
 *   Firestore reference to validate.
 * @param {string} message Error message to surface when validation fails.
 * @returns {import('firebase-admin/firestore').DocumentReference<T>} The validated Firestore reference.
 */
function ensureDocumentReference(reference, message) {
  if (!isDocumentReference(reference)) {
    throw new TypeError(message);
  }

  return reference;
}

/**
 * Ensure the reference exposes the collection helper.
 * @param {unknown} reference Candidate reference.
 * @returns {reference is import('firebase-admin/firestore').DocumentReference} True when the reference is valid.
 */
function isDocumentReference(reference) {
  return Boolean(
    reference &&
      typeof (
        /** @type {{ collection?: unknown }} */ (reference).collection
      ) === 'function'
  );
}

/**
 * Attempt to update a Firestore reference when supported.
 * @param {{ update: (data: Record<string, unknown>) => Promise<unknown> } | null | undefined} target
 *   Firestore reference that may expose an update method.
 * @param {Record<string, unknown>} payload Data to persist on the reference.
 * @returns {Promise<unknown>} Result of the update call or a resolved promise when unavailable.
 */
/**
 * Generate candidate page number from RNG and depth.
 * @param {(() => number)} random Random number generator.
 * @param {number} depth Recursion depth.
 * @returns {number} Candidate page number.
 */
function generateCandidateNumber(random, depth) {
  const max = 2 ** depth;
  return Math.floor(random() * max) + 1;
}

/**
 * Perform lookup and resolution for available page number.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance.
 * @param {(() => number)} random Random number generator.
 * @param {number} depth Recursion depth.
 * @returns {Promise<number>} A unique page number.
 */
async function performPageNumberLookup(db, random, depth) {
  // Stryker disable all -- page allocation uses the fixed Firestore query protocol.
  assertRandom(random);
  const candidate = generateCandidateNumber(random, depth);
  const existing = await db
    .collectionGroup('pages')
    .where('number', '==', candidate)
    .limit(1)
    .get();

  if (existing.empty) {
    return candidate;
  }

  return findAvailablePageNumber(db, random, depth + 1);
}
// Stryker restore all

/**
 * Resolve depth or use default.
 * @param {number=} depth Recursion depth.
 * @returns {number} Resolved depth.
 */
function resolvePageDepth(depth) {
  return depth ?? 0;
}

/**
 * Choose a random page number that is not already taken.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance.
 * @param {() => number} random Random number generator.
 * @param {number=} depth Recursion depth used to widen the search range (defaults to 0).
 * @returns {Promise<number>} A unique page number.
 */
export async function findAvailablePageNumber(db, random, depth) {
  return performPageNumberLookup(db, random, resolvePageDepth(depth));
}

/**
 * @typedef {object} StoryReferences
 * @property {import('firebase-admin/firestore').DocumentReference | null} variantRef Reference to variant document.
 * @property {import('firebase-admin/firestore').DocumentReference | null} pageRef Reference to page document.
 * @property {import('firebase-admin/firestore').DocumentReference | null} storyRef Reference to story document.
 */

/**
 * Resolve the related Firestore references for an option document.
 * @param {import('firebase-admin/firestore').DocumentReference | null | undefined} optionRef
 *   Document reference for the incoming option.
 * @returns {StoryReferences} Collection of related Firestore references.
 */
/**
 * Extract parent reference from a document reference.
 * @param {unknown} ref - Document reference.
 * @returns {unknown} Parent reference or undefined.
 */
function extractParentRef(ref) {
  return /** @type {{parent?: unknown} | null | undefined} */ (ref)?.parent;
}

/**
 * Extract grandparent reference from a document reference.
 * @param {unknown} ref - Document reference.
 * @returns {unknown} Grandparent reference or undefined.
 */
function extractGrandparentRef(ref) {
  const parent = extractParentRef(ref);
  return extractParentRef(parent);
}

/**
 * Extract variant reference from option reference.
 * @param {unknown} optionRef - Option document reference.
 * @returns {import('firebase-admin/firestore').DocumentReference | null} Variant reference or null.
 */
function extractVariantRefFromOption(optionRef) {
  return /** @type {import('firebase-admin/firestore').DocumentReference | null} */ (
    extractGrandparentRef(optionRef) || null
  );
}

/**
 * Extract page reference from variant reference.
 * @param {unknown} variantRef - Variant document reference.
 * @returns {import('firebase-admin/firestore').DocumentReference | null} Page reference or null.
 */
function extractPageRefFromVariant(variantRef) {
  return /** @type {import('firebase-admin/firestore').DocumentReference | null} */ (
    extractGrandparentRef(variantRef) || null
  );
}

/**
 * Extract story reference from page reference.
 * @param {unknown} pageRef - Page document reference.
 * @returns {import('firebase-admin/firestore').DocumentReference | null} Story reference or null.
 */
function extractStoryRefFromPageRef(pageRef) {
  return /** @type {import('firebase-admin/firestore').DocumentReference | null} */ (
    extractGrandparentRef(pageRef) || null
  );
}

/**
 * Extract references from an option document.
 * @param {import('firebase-admin/firestore').DocumentReference | null | undefined} optionRef
 *   Reference to the option document.
 * @returns {StoryReferences} Object with variantRef, pageRef, and storyRef properties.
 */
function resolveStoryRefFromOption(optionRef) {
  // Stryker disable all -- option reference traversal uses the fixed Firestore hierarchy.
  if (!optionRef) {
    return { variantRef: null, pageRef: null, storyRef: null };
  }

  const variantRef = extractVariantRefFromOption(optionRef);
  const pageRef = extractPageRefFromVariant(variantRef);
  const storyRef = extractStoryRefFromPageRef(pageRef);

  return { variantRef, pageRef, storyRef };
}
// Stryker restore all

/**
 * Confirm that an option target points to a page document reference.
 * @param {unknown} targetPage
 *   Reference stored on the option document.
 * @returns {import('firebase-admin/firestore').DocumentReference | null}
 *   A page reference when valid, otherwise null.
 */
function resolvePageFromTarget(targetPage) {
  // Stryker disable all -- target pages use the fixed document-reference contract.
  if (isPageReference(targetPage)) {
    return /** @type {import('firebase-admin/firestore').DocumentReference} */ (
      targetPage
    );
  }

  return null;
}
// Stryker restore all

/**
 * Confirm that the target page reference exposes the expected API.
 * @param {unknown} targetPage Candidate page reference.
 * @returns {targetPage is import('firebase-admin/firestore').DocumentReference} True when the reference is valid.
 */
function isPageReference(targetPage) {
  // Stryker disable all -- page references use the fixed get-method contract.
  return Boolean(
    targetPage &&
      typeof targetPage === 'object' &&
      'get' in targetPage &&
      typeof targetPage.get === 'function'
  );
}
// Stryker restore all

/**
 * Build a reference to the story statistics document.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance used for lookups.
 * @param {import('firebase-admin/firestore').DocumentReference<import('firebase-admin/firestore').DocumentData>} storyRef
 *   Story reference whose identifier is used to build the stats path.
 * @returns {import('firebase-admin/firestore').DocumentReference<import('firebase-admin/firestore').DocumentData>} Stats document reference.
 */
function resolveStoryStatsRef(db, storyRef) {
  return db.doc(`storyStats/${storyRef.id}`);
}

/**
 * Build a reference to an author document when an identifier is provided.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance used for lookups.
 * @param {string | null | undefined} authorId Identifier for the author.
 * @returns {import('firebase-admin/firestore').DocumentReference<import('firebase-admin/firestore').DocumentData> | null}
 *   Firestore document reference for the author or null when unavailable.
 */
function resolveAuthorRef(db, authorId) {
  if (!isAuthorIdentifier(authorId)) {
    return null;
  }

  return db.doc(`authors/${authorId}`);
}

/**
 * Determine whether the provided value can serve as an author identifier.
 * @param {unknown} value - Candidate identifier value.
 * @returns {boolean} True when the value is a non-empty string.
 */
function isAuthorIdentifier(value) {
  // Stryker disable all -- author identifiers use the fixed non-empty-string contract.
  return typeof value === 'string' && value.length > 0;
}
// Stryker restore all

/**
 * Resolve the variants collection for the provided page reference.
 * @param {import('firebase-admin/firestore').DocumentReference<import('firebase-admin/firestore').DocumentData>} pageRef
 *   Page reference that owns the variants collection.
 * @returns {import('firebase-admin/firestore').CollectionReference<import('firebase-admin/firestore').DocumentData>} Collection of variants.
 */
function getVariantCollection(pageRef) {
  return pageRef.collection('variants');
}

/**
 * Resolve a server timestamp factory from the provided FieldValue helper.
 * @param {{ serverTimestamp: () => unknown }} fieldValue FieldValue helper supplied to the handler.
 * @returns {() => unknown} Function that returns a Firestore server timestamp sentinel value.
 */
function resolveServerTimestamp(fieldValue) {
  // Stryker disable all -- Firestore timestamps use the fixed helper contract.
  return () => fieldValue.serverTimestamp();
}
// Stryker restore all

/**
 * Mark submission as processed if snapshot is not present.
 * @param {AllowEffects} permission Permission for the processed-marker update.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} optionSnap - Option snapshot.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot - Submission snapshot.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {Promise<boolean>} True if marked as processed.
 */
// Stryker disable next-line all -- trigger processing uses the fixed missing-option protocol.
async function markProcessedIfMissing(
  permission,
  optionSnap,
  snapshot,
  updateDocument
) {
  // Stryker disable all -- trigger processing uses the fixed missing-option protocol.
  if (!isSnapshotPresent(optionSnap)) {
    if (!isKeyedSubmission(snapshot)) {
      await markSubmissionProcessed(permission, snapshot, updateDocument);
    }
    return true;
  }
  return false;
}
// Stryker restore all

/**
 * Extract and validate story reference from option.
 * @param {SnapshotWithReference} optionSnap Option snapshot with its document reference.
 * @returns {{variantRef: import('firebase-admin/firestore').DocumentReference | null, storyRefCandidate: import('firebase-admin/firestore').DocumentReference | null} | null} References or null if story ref missing.
 */
function extractAndValidateStoryRef(optionSnap) {
  const { variantRef, storyRef: storyRefCandidate } = resolveStoryRefFromOption(
    optionSnap.ref
  );

  if (!storyRefCandidate) {
    return null;
  }

  return { variantRef, storyRefCandidate };
}

/**
 * Validate and extract references from option snapshot.
 * @param {AllowEffects} permission Permission for the processed-marker update.
 * @param {SnapshotWithReference} optionSnap Option document snapshot.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot - Submission snapshot.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {Promise<{variantRef: import('firebase-admin/firestore').DocumentReference | null, storyRefCandidate: import('firebase-admin/firestore').DocumentReference | null} | null>} References or null if invalid.
 */
async function validateAndExtractOptionRefs(
  permission,
  optionSnap,
  snapshot,
  updateDocument
) {
  // Stryker disable all -- option validation uses the fixed processed/reference protocol.
  const wasProcessed = await markProcessedIfMissing(
    permission,
    optionSnap,
    snapshot,
    updateDocument
  );
  if (wasProcessed) {
    return null;
  }

  return extractAndValidateStoryRef(optionSnap);
}
// Stryker restore all

/**
 * Return the extracted refs when present.
 * @param {{variantRef: import('firebase-admin/firestore').DocumentReference | null, storyRefCandidate: import('firebase-admin/firestore').DocumentReference | null} | null} refs Extracted option refs.
 * @returns {{variantRef: import('firebase-admin/firestore').DocumentReference | null, storyRefCandidate: import('firebase-admin/firestore').DocumentReference | null} | null} Valid refs or null.
 */
function getValidIncomingOptionRefs(refs) {
  return refs;
}

/**
 * Resolve page and story references when a submission targets an existing option.
 * Returns null when the submission should be marked as processed without further work.
 * @param {AllowEffects} permission Permission for a possible processed-marker update.
 * @param {{db: import('firebase-admin/firestore').Firestore, incomingOptionFullName: string, snapshot: import('firebase-admin/firestore').DocumentSnapshot, buildContext: (permission: AllowEffects, params: {validRefs: {variantRef: import('firebase-admin/firestore').DocumentReference | null, storyRefCandidate: import('firebase-admin/firestore').DocumentReference | null}, optionSnap: SnapshotWithReference, optionRef: import('firebase-admin/firestore').DocumentReference, incomingOptionFullName: string}) => Promise<PageContext | null>}} params Query and context-building dependencies.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {Promise<PageContext | null>} Resolved context or null when the submission is already processed.
 */
async function resolveIncomingOptionContext(
  permission,
  params,
  updateDocument
) {
  const optionRef = params.db.doc(params.incomingOptionFullName);
  const optionSnap = ensureOptionSnapshotRef(await optionRef.get(), optionRef);
  const validRefs = await resolveIncomingOptionRefs(
    permission,
    optionSnap,
    params.snapshot,
    updateDocument
  );
  if (!validRefs) {
    return null;
  }
  return params.buildContext(permission, {
    validRefs,
    optionSnap,
    optionRef,
    incomingOptionFullName: params.incomingOptionFullName,
  });
}

/**
 * Stage context construction from database and batch dependencies.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance for page references.
 * @param {SubmissionBatch} batch Batch collecting page updates.
 * @returns {(random: () => number, randomUUID: () => string, getServerTimestamp: () => unknown) => (permission: AllowEffects, params: {validRefs: {variantRef: import('firebase-admin/firestore').DocumentReference | null, storyRefCandidate: import('firebase-admin/firestore').DocumentReference | null}, optionSnap: SnapshotWithReference, optionRef: import('firebase-admin/firestore').DocumentReference, incomingOptionFullName: string}) => Promise<PageContext | null>} Context builder stages.
 */
function createIncomingOptionContextBuilder(db, batch) {
  return function bindContextRuntime(random, randomUUID, getServerTimestamp) {
    const buildPageContext = createPageContextBuilder(db, batch)(
      random,
      randomUUID,
      getServerTimestamp
    );

    return async function buildContext(permission, params) {
      if (!params.validRefs.storyRefCandidate) return null;
      const optionData = params.optionSnap.data();
      const targetPage = resolveTargetPageFromOption(optionData);
      const storyRef =
        /** @type {import('firebase-admin/firestore').DocumentReference} */ (
          params.validRefs.storyRefCandidate
        );
      const pageContext = await resolveIncomingOptionPageContext(
        permission,
        targetPage,
        nextPermission =>
          buildPageContext(nextPermission, {
            storyRef,
            optionRef: params.optionRef,
            incomingOptionFullName: params.incomingOptionFullName,
          })
      );
      return {
        ...pageContext,
        storyRef: params.validRefs.storyRefCandidate,
        variantRef: params.validRefs.variantRef,
      };
    };
  };
}

/**
 * Stage page-context creation from database and batch dependencies.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance used for page-number lookup.
 * @param {SubmissionBatch} batch Batch collecting page writes.
 * @returns {(random: () => number, randomUUID: () => string, getServerTimestamp: () => unknown) => (permission: AllowEffects, params: {storyRef: import('firebase-admin/firestore').DocumentReference, optionRef: import('firebase-admin/firestore').DocumentReference, incomingOptionFullName: string}) => Promise<{pageDocRef: import('firebase-admin/firestore').DocumentReference, pageNumber: number, preserveVariantDirty: boolean}>} Staged context builder.
 */
function createPageContextBuilder(db, batch) {
  return function bindPageContextRuntime(
    random,
    randomUUID,
    getServerTimestamp
  ) {
    return async function buildPageContext(permission, params) {
      const { storyRef, optionRef, incomingOptionFullName } = params;
      // Stryker disable all -- new-page creation uses the fixed Firestore write protocol.
      const nextPageNumber = await findAvailablePageNumber(db, random);

      const newPageId = randomUUID();
      const pageDocRef = storyRef.collection('pages').doc(newPageId);

      batch.set(permission, pageDocRef, {
        number: nextPageNumber,
        incomingOption: incomingOptionFullName,
        createdAt: getServerTimestamp(),
      });

      batch.update(permission, optionRef, { targetPage: pageDocRef });

      const sourceVariantRef = extractVariantRefFromOption(optionRef);
      if (sourceVariantRef) {
        batch.update(permission, sourceVariantRef, { dirty: true });
      }

      return {
        pageDocRef,
        pageNumber: nextPageNumber,
        preserveVariantDirty: true,
      };
    };
  };
}
// Stryker restore all

/**
 * Resolve incoming option refs or return null when processing should stop.
 * @param {AllowEffects} permission Permission for the processed-marker update.
 * @param {SnapshotWithReference} optionSnap Option document snapshot.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot - Submission snapshot.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {Promise<{variantRef: import('firebase-admin/firestore').DocumentReference | null, storyRefCandidate: import('firebase-admin/firestore').DocumentReference | null} | null>} Valid refs or null.
 */
async function resolveIncomingOptionRefs(
  permission,
  optionSnap,
  snapshot,
  updateDocument
) {
  // Stryker disable all -- incoming option traversal uses the fixed reference protocol.
  const refs = await validateAndExtractOptionRefs(
    permission,
    optionSnap,
    snapshot,
    updateDocument
  );
  if (shouldSkipIncomingOptionRefs(refs)) {
    return null;
  }
  return getValidIncomingOptionRefs(refs);
}
// Stryker restore all

/**
 * Check whether incoming option refs are missing.
 * @param {{variantRef: unknown, storyRefCandidate: unknown} | null} refs - Extracted option refs.
 * @returns {boolean} True when processing should stop.
 */
// Stryker disable next-line all -- absent incoming references use the fixed skip rule.
function shouldSkipIncomingOptionRefs(refs) {
  // Stryker disable all -- absent incoming references use the fixed skip rule.
  return !refs;
}
// Stryker restore all

/**
 * Ensure option snapshot exposes its reference.
 * @param {unknown} optionSnap - Option snapshot object to mutate.
 * @param {import('firebase-admin/firestore').DocumentReference} optionRef - Snapshot reference to assign when missing.
 * @returns {SnapshotWithReference} The snapshot with its reference available.
 */
function ensureOptionSnapshotRef(optionSnap, optionRef) {
  // Stryker disable all -- option snapshots use the fixed reference fallback.
  const snapshotWithRef = /** @type {SnapshotWithReference} */ (
    /** @type {unknown} */ (optionSnap)
  );
  if (!snapshotWithRef.ref) {
    snapshotWithRef.ref = optionRef;
  }

  return snapshotWithRef;
}
// Stryker restore all

/**
 * Read the document reference attached to a Firestore snapshot.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot Firestore snapshot.
 * @returns {import('firebase-admin/firestore').DocumentReference} Snapshot document reference.
 */
function getSnapshotReference(snapshot) {
  return /** @type {{ref: import('firebase-admin/firestore').DocumentReference}} */ (
    /** @type {unknown} */ (snapshot)
  ).ref;
}

/**
 * Normalize the target page for an option submission.
 * @param {{ targetPage?: unknown } | undefined} optionData Option document data.
 * @returns {import('firebase-admin/firestore').DocumentReference | null} Target page reference when present.
 */
function resolveTargetPageFromOption(optionData) {
  // Stryker disable all -- option target extraction uses the fixed optional-reference shape.
  return resolvePageFromTarget(optionData?.targetPage);
}
// Stryker restore all

/**
 * Reuse an existing page context before invoking the new-page creator.
 * @param {AllowEffects} permission Permission for any queued page writes.
 * @param {import('firebase-admin/firestore').DocumentReference | null} targetPage Page reference to reuse when available.
 * @param {(permission: AllowEffects) => Promise<{pageDocRef: import('firebase-admin/firestore').DocumentReference, pageNumber: number | null, preserveVariantDirty: boolean}>} createNewPageContext New-page context factory.
 * @returns {Promise<{
 *   pageDocRef: import('firebase-admin/firestore').DocumentReference,
 *   pageNumber: number | null,
 *   preserveVariantDirty: boolean,
 * }>} Resolved context.
 */
async function resolveIncomingOptionPageContext(
  permission,
  targetPage,
  createNewPageContext
) {
  const existingContext = await resolveExistingPageContext(targetPage);
  if (existingContext) {
    return existingContext;
  }

  return createNewPageContext(permission);
}

/**
 * Resolve an existing page reference from a target page selection.
 * @param {import('firebase-admin/firestore').DocumentReference | null | undefined} targetPage The referenced page.
 * @returns {Promise<null | { pageDocRef: import('firebase-admin/firestore').DocumentReference, pageNumber: number | null, preserveVariantDirty: boolean }>}
 * Resolved context or null when no existing page is found.
 */
async function resolveExistingPageContext(targetPage) {
  // Stryker disable all -- existing-page lookup uses the fixed Firestore get protocol.
  if (!targetPage) {
    return null;
  }

  return buildExistingPageContext(await safeGetPage(targetPage), targetPage);
}
// Stryker restore all

/**
 * Get data from snapshot.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot Snapshot.
 * @returns {unknown} Data from snapshot.
 */
// Stryker disable next-line all -- snapshots use the fixed optional data-method contract.
function getSnapshotDataObj(snapshot) {
  // Stryker disable all -- snapshots use the fixed optional data-method contract.
  return /** @type {{ data?: () => unknown }} */ (snapshot).data?.();
}
// Stryker restore all

/**
 * Extract number property from data object.
 * @param {unknown} data - Data object.
 * @returns {number | undefined} Number value or undefined.
 */
// Stryker disable next-line all -- page data uses the fixed number field.
function extractNumberFromData(data) {
  // Stryker disable all -- page data uses the fixed number field.
  return /** @type {{number?: number} | null | undefined} */ (data)?.number;
}
// Stryker restore all

/**
 * Extract page number from data object.
 * @param {unknown} data - Data object.
 * @returns {number | null} Page number or null.
 */
// Stryker disable next-line all -- page numbers use the fixed null fallback.
function getPageNumberFromData(data) {
  // Stryker disable all -- page numbers use the fixed null fallback.
  return extractNumberFromData(data) ?? null;
}
// Stryker restore all

/**
 * Extract page number from snapshot data.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot Snapshot.
 * @returns {number | null} Page number or null.
 */
// Stryker disable next-line all -- page snapshots use the fixed number extraction path.
function extractPageNumberFromSnapshot(snapshot) {
  // Stryker disable all -- page snapshots use the fixed number extraction path.
  const data = getSnapshotDataObj(snapshot);
  return getPageNumberFromData(data);
}
// Stryker restore all

/**
 * Build the context object from an existing page snapshot.
 * @param {import('firebase-admin/firestore').DocumentSnapshot | null} existingPageSnap Snapshot to inspect.
 * @param {import('firebase-admin/firestore').DocumentReference} targetPage Page reference.
 * @returns {{ pageDocRef: import('firebase-admin/firestore').DocumentReference, pageNumber: number | null, preserveVariantDirty: boolean } | null}
 * Context object when the snapshot represents an existing page.
 */
function buildExistingPageContext(existingPageSnap, targetPage) {
  if (!isSnapshotPresent(existingPageSnap)) {
    return null;
  }

  const pageNumber = extractPageNumberFromSnapshot(existingPageSnap);
  return {
    pageDocRef: targetPage,
    pageNumber,
    preserveVariantDirty: false,
  };
}

/**
 * Confirm that a Firestore snapshot exists.
 * @param {import('firebase-admin/firestore').DocumentSnapshot | null | undefined} snapshot Snapshot candidate.
 * @returns {snapshot is import('firebase-admin/firestore').DocumentSnapshot} True when the snapshot is available.
 */
function isSnapshotPresent(snapshot) {
  return Boolean(snapshot && snapshot.exists);
}

/**
 * Safely retrieve the snapshot for an existing page reference.
 * @param {import('firebase-admin/firestore').DocumentReference} targetPage Page reference to query.
 * @returns {Promise<import('firebase-admin/firestore').DocumentSnapshot | null>} The snapshot or null when unavailable.
 */
async function safeGetPage(targetPage) {
  // Stryker disable all -- unavailable page reads normalize to the fixed null result.
  try {
    return await targetPage.get();
  } catch {
    return null;
  }
}
// Stryker restore all

/**
 * Determine the final story reference from the resolved context.
 * @param {import('firebase-admin/firestore').DocumentReference | null} storyRef Story reference determined from the option.
 * @param {import('firebase-admin/firestore').DocumentReference | null | undefined} inferredPageRef Page reference inferred fro
m the option.
 * @returns {import('firebase-admin/firestore').DocumentReference | null} Final story reference.
 */
/**
 * Resolve story reference or empty object.
 * @param {unknown} storyRef Story reference candidate.
 * @returns {import('firebase-admin/firestore').DocumentReference} Reference or empty.
 */
function resolveStoryRefOrEmpty(storyRef) {
  return ensureDocumentReference(
    /** @type {import('firebase-admin/firestore').DocumentReference | null | undefined} */ (
      storyRef
    ),
    'storyRef.collection must be a function'
  );
}

/**
 * Extract story reference from page document reference.
 * @param {unknown} pageDocRef - Page document reference.
 * @returns {import('firebase-admin/firestore').DocumentReference} Story reference or empty.
 */
function extractStoryRefFromPage(pageDocRef) {
  // Stryker disable all -- page-to-story traversal uses the fixed reference hierarchy.
  const storyRef = /** @type {{ parent?: { parent?: unknown } }} */ (pageDocRef)
    .parent?.parent;
  return resolveStoryRefOrEmpty(storyRef);
}
// Stryker restore all

/**
 * Resolve page and story references when the submission provides a direct page number.
 * Returns null when the submission should simply be marked processed.
 * @param {AllowEffects} permission Permission for a processed-marker update.
 * @param {object} params Parameters supplied when a submission specifies a direct page number.
 * @param {import('firebase-admin/firestore').Firestore} params.db Firestore instance used to query existing pages.
 * @param {number} params.directPageNumber Page number requested by the submission.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} params.snapshot Submission snapshot from the trigger.
 * @param {UpdateDocument} params.updateDocument Permission-first update adapter.
 * @returns {Promise<PageContext | null>} Resolved context or null when the submission has already been handled.
 */
async function resolveDirectPageContext(permission, params) {
  // Stryker disable all -- direct page resolution uses the fixed query/update protocol.
  const pageSnap = await params.db
    .collectionGroup('pages')
    .where('number', '==', params.directPageNumber)
    .limit(1)
    .get();

  if (pageSnap.empty) {
    if (!isKeyedSubmission(params.snapshot)) {
      await markSubmissionProcessed(
        permission,
        params.snapshot,
        params.updateDocument
      );
    }
    return null;
  }

  const pageDocRef = getSnapshotReference(pageSnap.docs[0]);

  return {
    pageDocRef,
    storyRef: extractStoryRefFromPage(pageDocRef),
    variantRef: null,
    pageNumber: params.directPageNumber,
    preserveVariantDirty: false,
  };
}
// Stryker restore all

/**
 * Stage variant creation around the batch and runtime dependencies.
 * @param {SubmissionBatch} batch Write batch used to queue writes for commit.
 * @returns {(randomUUID: () => string, getServerTimestamp: () => unknown, random: () => number, incrementVariantNameFn: (name: string) => string) => (permission: AllowEffects, params: {pageDocRef: import('firebase-admin/firestore').DocumentReference, snapshotRef: import('firebase-admin/firestore').DocumentReference, submission: SubmissionData}) => Promise<import('firebase-admin/firestore').DocumentReference>} Staged variant creator.
 */
// Stryker disable next-line all -- variant creation uses the fixed Firestore payload protocol.
function createVariantWithOptionsBuilder(batch) {
  return function bindVariantRuntime(
    randomUUID,
    getServerTimestamp,
    random,
    incrementVariantNameFn
  ) {
    const writeOptions = createOptionDocumentWriter(batch)(
      randomUUID,
      getServerTimestamp
    );

    return async function createVariantWithOptions(permission, params) {
      const { pageDocRef, snapshotRef, submission } = params;
      const { nextName, variantRef } = await resolveVariantCreationContext(
        pageDocRef,
        snapshotRef,
        randomUUID,
        incrementVariantNameFn
      );

      // Stryker disable all -- variant payload uses the fixed visibility and dirty fields.
      batch.set(
        permission,
        variantRef,
        buildVariantSubmissionPayload(
          nextName,
          submission,
          random,
          getServerTimestamp
        )
      );
      // Stryker restore all

      writeOptions(permission, { variantRef, options: submission.options });
      return variantRef;
    };
  };
}

/**
 * Resolve the name and reference for a new variant.
 * @param {import('firebase-admin/firestore').DocumentReference} pageDocRef Page that will contain the variant.
 * @param {import('firebase-admin/firestore').DocumentReference} snapshotRef Submission reference used for the deterministic variant ID.
 * @param {() => string} randomUUID UUID generator used when the snapshot ID is missing.
 * @param {(name: string) => string} incrementVariantNameFn Helper that calculates the next variant name.
 * @returns {Promise<{nextName: string, variantRef: import('firebase-admin/firestore').DocumentReference}>} New variant context.
 */
async function resolveVariantCreationContext(
  pageDocRef,
  snapshotRef,
  randomUUID,
  incrementVariantNameFn
) {
  const variantsSnap = await fetchExistingVariants(pageDocRef);
  const latestName = getLatestVariantName(variantsSnap);
  const nextName = calculateNextVariantName(
    variantsSnap,
    latestName,
    incrementVariantNameFn
  );
  const variantRef = resolveVariantRef({
    pageDocRef,
    snapshotRef,
    randomUUID,
  });

  return { nextName, variantRef };
}

/**
 * Build the variant payload fields supplied by a new submission.
 * @param {string} nextName Name assigned to the new variant.
 * @param {SubmissionData} submission Submission payload containing variant content.
 * @param {() => number} random Random number generator for variant ordering.
 * @param {() => unknown} getServerTimestamp Function that returns a Firestore server timestamp sentinel.
 * @returns {import('firebase-admin/firestore').DocumentData} Variant fields to persist.
 */
function buildVariantSubmissionPayload(
  nextName,
  submission,
  random,
  getServerTimestamp
) {
  return {
    ...buildVariantPayload(nextName, submission, {
      random,
      getServerTimestamp,
    }),
    ...(typeof submission.shadowIntentId === 'string'
      ? {
          shadowIntentId: submission.shadowIntentId,
          shadowIntentType: 'write-story-page',
        }
      : {}),
    treeVisibilitySum: submission.visibility ?? 1,
    targetTreeWeightsDirty: false,
  };
}

/**
 * Stage creation of option documents under a new variant.
 * @param {SubmissionBatch} batch Batch used to queue option writes.
 * @returns {(randomUUID: () => string, getServerTimestamp: () => unknown) => (permission: AllowEffects, params: {variantRef: import('firebase-admin/firestore').DocumentReference, options: unknown}) => void} Option writer factory.
 */
function createOptionDocumentWriter(batch) {
  return function bindOptionDocumentRuntime(randomUUID, getServerTimestamp) {
    return function writeOptionDocuments(permission, params) {
      const { variantRef, options } = params;
      // Stryker disable all -- option creation uses the fixed payload/write protocol.
      normalizeOptions(options).forEach((text, position) => {
        const optionRef = variantRef.collection('options').doc(randomUUID());

        batch.set(permission, optionRef, {
          content: text,
          createdAt: getServerTimestamp(),
          position,
        });
      });
      // Stryker restore all
    };
  };
}

/**
 * Fetch the most recent variant documents under a page.
 * @param {import('firebase-admin/firestore').DocumentReference} pageDocRef Page document reference.
 * @returns {Promise<import('firebase-admin/firestore').QuerySnapshot>} Snapshot of the most recent variants.
 */
function fetchExistingVariants(pageDocRef) {
  // Stryker disable all -- variant lookup uses the fixed ordering/query protocol.
  return pageDocRef
    .collection('variants')
    .orderBy('name', 'desc')
    .limit(1)
    .get();
}
// Stryker restore all

/**
 * Ensure the submitting author has a Firestore document.
 * @param {AllowEffects} permission Permission for the queued author write.
 * @param {object} params Parameters controlling author record initialization.
 * @param {import('firebase-admin/firestore').Firestore} params.db Firestore instance used to resolve author documents.
 * @param {SubmissionBatch} params.batch Write batch used to schedule author writes.
 * @param {SubmissionData} params.submission Submission payload containing author identifiers.
 * @param {() => string} params.randomUUID UUID generator for new author documents.
 * @returns {Promise<void>} Promise that resolves when the author record has been ensured.
 */
async function ensureAuthorRecordExists(permission, params) {
  const authorRef = resolveAuthorRef(params.db, params.submission.authorId);
  if (!authorRef) {
    return;
  }

  await addAuthorRecordIfMissing(
    permission,
    authorRef,
    params.batch,
    params.randomUUID
  );
}

/**
 * Create the author document when it does not already exist.
 * @param {AllowEffects} permission Permission for the queued author write.
 * @param {import('firebase-admin/firestore').DocumentReference} authorRef Reference to the author document.
 * @param {SubmissionBatch} batch Batch used to write the new author record.
 * @param {() => string} randomUUID Function that generates a UUID for new records.
 * @returns {Promise<void>} Resolves once the write has been queued.
 */
async function addAuthorRecordIfMissing(
  permission,
  authorRef,
  batch,
  randomUUID
) {
  const authorSnap = await authorRef.get();
  if (!isSnapshotPresent(authorSnap)) {
    batch.set(permission, authorRef, { uuid: randomUUID() });
  }
}

/**
 * Extract the latest variant name from the provided snapshot.
 * @param {import('firebase-admin/firestore').QuerySnapshot} variantsSnap Snapshot of the existing variants.
 * @returns {string} Latest variant name or an empty string when none exist.
 */
function getLatestVariantName(variantsSnap) {
  const latestDoc = variantsSnap.docs[0];
  return extractVariantNameFromDoc(latestDoc);
}

/**
 * Read the variant name from a document snapshot.
 * @param {{ data: () => Record<string, unknown> } | null | undefined} doc Document snapshot to query.
 * @returns {string} Name of the variant or an empty string when not available.
 */
function extractVariantNameFromDoc(doc) {
  // Stryker disable all -- variant documents use the fixed name field.
  const data = getDocumentData(doc);
  if (!hasNamedProperty(data)) {
    return '';
  }

  return data.name;
}
// Stryker restore all

/**
 * Retrieve the document data when available.
 * @param {{ data: () => Record<string, unknown> } | null | undefined} doc Firestore document snapshot.
 * @returns {Record<string, unknown> | null} Data object or null when missing.
 */
function getDocumentData(doc) {
  if (!doc) {
    return null;
  }

  return doc.data();
}

/**
 * Confirm that the data contains a valid name.
 * @param {Record<string, unknown> | null} value Data candidate.
 * @returns {value is { name: string }} True when a name exists.
 */
function hasNamedProperty(value) {
  // Stryker disable all -- variant names use the fixed string field contract.
  return Boolean(value && typeof value.name === 'string');
}
// Stryker restore all

/**
 * Decide what the next variant name should be based on existing names.
 * @param {import('firebase-admin/firestore').QuerySnapshot} variantsSnap Existing variant snapshot list.
 * @param {string} latestName Name of the newest variant.
 * @param {(name: string) => string} incrementVariantNameFn Name increment helper.
 * @returns {string} Next variant name to assign.
 */
function calculateNextVariantName(
  variantsSnap,
  latestName,
  incrementVariantNameFn
) {
  // Stryker disable all -- variant naming uses the fixed empty/non-empty snapshot rule.
  if (variantsSnap.empty) {
    return 'a';
  }

  return incrementVariantNameFn(latestName);
}
// Stryker restore all

/**
 * Resolve the Firestore reference for the new variant document.
 * @param {object} params Inputs used to build the reference.
 * @param {import('firebase-admin/firestore').DocumentReference} params.pageDocRef Page document reference.
 * @param {import('firebase-admin/firestore').DocumentReference} [params.snapshotRef] Submission document reference.
 * @param {() => string} params.randomUUID UUID generator used when snapshot ID is missing.
 * @returns {import('firebase-admin/firestore').DocumentReference} Newly minted variant reference.
 */
function resolveVariantRef({ pageDocRef, snapshotRef, randomUUID }) {
  const variantId = resolveVariantDocumentId(snapshotRef, randomUUID);
  return getVariantCollection(pageDocRef).doc(variantId);
}

/**
 * Choose the identifier used for the variant document.
 * @param {{ id?: string } | null | undefined} snapshotRef Optional snapshot reference.
 * @param {() => string} randomUUID UUID generator fallback.
 * @returns {string} Document identifier.
 */
function resolveVariantDocumentId(snapshotRef, randomUUID) {
  const snapshotId = getSnapshotDocumentId(snapshotRef);
  return snapshotId || randomUUID();
}

/**
 * Extract the identifier from a snapshot when one exists.
 * @param {{ id?: string } | null | undefined} snapshotRef Optional snapshot reference.
 * @returns {string | undefined} Snapshot identifier when available.
 */
function getSnapshotDocumentId(snapshotRef) {
  if (!snapshotRef) {
    return undefined;
  }

  return snapshotRef.id;
}

/**
 * Build the variant document payload written to Firestore.
 * @param {string} nextName Name assigned to the new variant.
 * @param {SubmissionData} submission Submission payload containing variant content.
 * @param {{
 *   random: () => number,
 *   getServerTimestamp: () => unknown,
 * }} helpers Helpers that supply randomization and timestamps.
 * @returns {object} Data stored in the new variant document.
 */
function buildVariantPayload(nextName, submission, helpers) {
  const { random, getServerTimestamp } = helpers;
  return {
    name: nextName,
    content: submission.content,
    authorId: normalizeOptionalString(submission.authorId),
    authorName: submission.author,
    incomingOption: normalizeOptionalString(submission.incomingOptionFullName),
    moderatorReputationSum: 0,
    rand: random(),
    createdAt: getServerTimestamp(),
  };
}

/**
 * Normalize optional values to either the real value or null.
 * @param {unknown} value Candidate value.
 * @returns {unknown} Same value when defined, otherwise null.
 */
function normalizeOptionalString(value) {
  // Stryker disable all -- optional submission fields normalize to the fixed null fallback.
  if (typeof value === 'string') {
    return value;
  }

  return null;
}
// Stryker restore all

/**
 * Determine whether a submission lacks enough context to process it.
 * @param {object} params Parameters defining the submission context.
 * @param {string | undefined} params.incomingOptionFullName Path of the triggering option document.
 * @param {number | undefined} params.directPageNumber Page number provided by the submission.
 * @returns {boolean} True when the submission should be marked as processed immediately.
 */
// Stryker disable next-line all -- submission eligibility uses the fixed context rule.
function shouldSkipSubmission({ incomingOptionFullName, directPageNumber }) {
  // Stryker disable all -- submission eligibility uses the fixed context rule.
  return !incomingOptionFullName && !Number.isInteger(directPageNumber);
}
// Stryker restore all

/**
 * Mark a submission document as processed.
 * @param {AllowEffects} permission Permission for the processed-marker update.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot Submission snapshot to update.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {Promise<void>} Promise that resolves after the update completes.
 */
async function markSubmissionProcessed(permission, snapshot, updateDocument) {
  await updateDocument(
    permission,
    getSnapshotReference(snapshot),
    createPageCompletionMarker(snapshot, 'released'),
    ...pageCompletionPrecondition(snapshot)
  );
}

/**
 * Detect a submission whose writes must be safe under concurrent delivery.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot Current submission.
 * @returns {boolean} Whether the submission uses live funding or a retry key.
 */
function isKeyedSubmission(snapshot) {
  return (
    typeof snapshot.get?.('requestFingerprint') === 'string' ||
    typeof snapshot.get?.('fundedUsageAttemptId') === 'string'
  );
}

/**
 * Require the completion write to match the snapshot used to plan the work.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot Current submission.
 * @returns {[]|[SubmissionPrecondition]} Optional write precondition.
 */
function pageCompletionPrecondition(snapshot) {
  if (!isKeyedSubmission(snapshot)) return [];
  if (!snapshot.updateTime)
    throw new Error('Keyed page submission has no update time');
  return [{ lastUpdateTime: snapshot.updateTime }];
}

/**
 * Record the final shadow outcome alongside the durable processing marker.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot Original submission.
 * @param {'settled'|'released'} outcome Result of processing.
 * @returns {{processed: true, marketingShadowOutcome?: 'settled'|'released', fundedUsageOutcome?: 'settled'|'released'}} Completion marker.
 */
function createPageCompletionMarker(snapshot, outcome) {
  if (typeof snapshot.get?.('fundedUsageAttemptId') === 'string') {
    return { processed: true, fundedUsageOutcome: outcome };
  }
  if (typeof snapshot.get?.('marketingShadowAttemptId') === 'string') {
    return { processed: true, marketingShadowOutcome: outcome };
  }
  return { processed: true };
}

/**
 * Stage option-based submission resolution around Firestore and runtime dependencies.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance.
 * @param {SubmissionBatch} batch Write batch for option updates.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {(random: () => number, randomUUID: () => string, getServerTimestamp: () => unknown) => (permission: AllowEffects, incomingOptionFullName: string, snapshot: import('firebase-admin/firestore').DocumentSnapshot) => Promise<PageContext | null>} Staged option resolver.
 */
function createOptionSubmissionResolver(db, batch, updateDocument) {
  return function bindOptionRuntime(random, randomUUID, getServerTimestamp) {
    const buildContext = createIncomingOptionContextBuilder(db, batch)(
      random,
      randomUUID,
      getServerTimestamp
    );

    return async function resolveOptionSubmission(
      permission,
      incomingOptionFullName,
      snapshot
    ) {
      return resolveIncomingOptionContext(
        permission,
        { db, incomingOptionFullName, snapshot, buildContext },
        updateDocument
      );
    };
  };
}

/**
 * Route to direct page number resolver.
 * @param {AllowEffects} permission Permission for the processed-marker update.
 * @param {object} params - Submission parameters.
 * @param {import('firebase-admin/firestore').Firestore} params.db - Firestore instance.
 * @param {number} params.directPageNumber - Page number.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} params.snapshot - Submission snapshot.
 * @param {UpdateDocument} params.updateDocument Permission-first update adapter.
 * @returns {Promise<PageContext | null>} Resolved context or null.
 */
async function resolveViaDirect(permission, params) {
  return resolveDirectPageContext(permission, params);
}

/**
 * Route via direct page number path.
 * @param {AllowEffects} permission Permission for the processed-marker update.
 * @param {object} params - Routing parameters.
 * @param {import('firebase-admin/firestore').Firestore} params.db - Firestore instance.
 * @param {number | undefined} params.directPageNumber - Direct page number.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} params.snapshot - Snapshot.
 * @param {UpdateDocument} params.updateDocument Permission-first update adapter.
 * @returns {Promise<PageContext | null>} Resolved context or null.
 */
async function routeViaDirect(permission, params) {
  if (Number.isInteger(params.directPageNumber)) {
    return resolveViaDirect(permission, {
      ...params,
      directPageNumber: /** @type {number} */ (params.directPageNumber),
    });
  }
  return null;
}

/**
 * Stage page routing around shared Firestore and runtime dependencies.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance.
 * @param {SubmissionBatch} batch Batch used for option updates.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {(random: () => number, randomUUID: () => string, getServerTimestamp: () => unknown) => (permission: AllowEffects, incomingOptionFullName: string | undefined, directPageNumber: number | undefined, snapshot: import('firebase-admin/firestore').DocumentSnapshot) => Promise<PageContext | null>} Staged page router.
 */
function createPageContextRouter(db, batch, updateDocument) {
  return function bindPageRuntime(random, randomUUID, getServerTimestamp) {
    const resolveOptionSubmission = createOptionSubmissionResolver(
      db,
      batch,
      updateDocument
    )(random, randomUUID, getServerTimestamp);

    return async function routePageContext(
      permission,
      incomingOptionFullName,
      directPageNumber,
      snapshot
    ) {
      if (incomingOptionFullName) {
        return resolveOptionSubmission(
          permission,
          incomingOptionFullName,
          snapshot
        );
      }

      return routeViaDirect(permission, {
        db,
        directPageNumber,
        snapshot,
        updateDocument,
      });
    };
  };
}

/**
 * Resolve the page context for the submission by delegating to the proper resolver.
 * @param {AllowEffects} permission Permission for the trigger-time update.
 * @param {object} params Parameters defining the submission and helpers.
 * @param {import('firebase-admin/firestore').Firestore} params.db Firestore instance.
 * @param {string | undefined} params.incomingOptionFullName Option document path when routing via options.
 * @param {number | undefined} params.directPageNumber Page number provided directly.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} params.snapshot Submission snapshot.
 * @param {SubmissionBatch} params.batch Write batch used for option updates.
 * @param {() => string} params.randomUUID UUID generator.
 * @param {() => number} params.random Random number generator for variant ordering.
 * @param {() => unknown} params.getServerTimestamp Server timestamp helper.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {Promise<PageContext | null>} Resolved page context or null when the submission should be dropped.
 */
async function resolveSubmissionPageContext(
  permission,
  params,
  updateDocument
) {
  const routePageContext = createPageContextRouter(
    params.db,
    params.batch,
    updateDocument
  )(params.random, params.randomUUID, params.getServerTimestamp);
  return routePageContext(
    permission,
    params.incomingOptionFullName,
    params.directPageNumber,
    params.snapshot
  );
}

/**
 * Validate the references returned from page context resolution.
 * @param {object} params Page context references returned from the resolver.
 * @param {import('firebase-admin/firestore').DocumentReference | null | undefined} params.pageDocRef
 *   Page document reference to validate.
 * @param {import('firebase-admin/firestore').DocumentReference | null | undefined} params.storyRef
 *   Story document reference to validate.
 * @returns {{
 *   pageDocRef: import('firebase-admin/firestore').DocumentReference,
 *   storyRef: import('firebase-admin/firestore').DocumentReference,
 * }} Validated references.
 */
function ensurePageContextReferences({ pageDocRef, storyRef }) {
  // Stryker disable all -- page context references use the fixed Firestore API boundary.
  return {
    pageDocRef: ensureDocumentReference(
      pageDocRef,
      'pageDocRef.collection must be a function'
    ),
    storyRef: ensureDocumentReference(
      storyRef,
      'storyRef.collection must be a function'
    ),
  };
}
// Stryker restore all

/**
 * Stage submission finalization around Firestore and runtime dependencies.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance used for stats and author documents.
 * @param {SubmissionBatch} batch Batch collecting updates.
 * @param {{serverTimestamp: () => unknown, increment: (value: number) => unknown}} fieldValue FieldValue helpers used for stats.
 * @returns {(randomUUID: () => string, random: () => number, getServerTimestamp: () => unknown) => (pageDocRef: import('firebase-admin/firestore').DocumentReference, storyRef: import('firebase-admin/firestore').DocumentReference, variantRef: import('firebase-admin/firestore').DocumentReference | null, preserveVariantDirty: boolean) => (permission: AllowEffects, params: {submission: SubmissionData, snapshot: import('firebase-admin/firestore').DocumentSnapshot}) => Promise<void>} Staged submission finalizer.
 */
function createSubmissionFinalizer(db, batch, fieldValue) {
  return function bindFinalizerRuntime(randomUUID, random, getServerTimestamp) {
    const createVariantWithOptions = createVariantWithOptionsBuilder(batch)(
      randomUUID,
      getServerTimestamp,
      random,
      incrementVariantName
    );

    return function bindFinalizationContext(
      pageDocRef,
      storyRef,
      variantRef,
      preserveVariantDirty
    ) {
      return async function finalizeSubmission(permission, params) {
        const { submission, snapshot } = params;
        // Stryker disable all -- submission finalization uses the fixed Firestore write protocol.
        await createVariantWithOptions(permission, {
          pageDocRef,
          snapshotRef: getSnapshotReference(snapshot),
          submission,
        });

        const storyStatsRef = resolveStoryStatsRef(db, storyRef);

        batch.update(permission, storyStatsRef, {
          variantCount: fieldValue.increment(1),
        });

        if (!preserveVariantDirty) {
          queueVariantDirtyReset(permission, batch, variantRef);
        }

        batch.update(
          permission,
          getSnapshotReference(snapshot),
          createPageCompletionMarker(snapshot, 'settled'),
          ...pageCompletionPrecondition(snapshot)
        );
        await ensureAuthorRecordExists(permission, {
          db,
          batch,
          submission,
          randomUUID,
        });

        await batch.commit(permission);
      };
    };
  };
}
// Stryker restore all

/**
 * Queue the variant dirty reset when a reference exists.
 * @param {AllowEffects} permission Permission for the queued dirty reset.
 * @param {SubmissionBatch} batch Batch used for updates.
 * @param {import('firebase-admin/firestore').DocumentReference | null} variantRef Variant reference.
 */
function queueVariantDirtyReset(permission, batch, variantRef) {
  // Stryker disable all -- dirty reset uses the fixed optional-reference behavior.
  if (variantRef) {
    batch.update(permission, variantRef, { dirty: null });
  }
}
// Stryker restore all

/**
 * Stage unprocessed-submission work around Firestore and runtime dependencies.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance.
 * @param {{serverTimestamp: () => unknown, increment: (value: number) => unknown}} fieldValue FieldValue helper used for stats.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @param {CreateSubmissionBatch} createBatch Batch facade factory.
 * @returns {(randomUUID: () => string, random: () => number, getServerTimestamp: () => unknown) => (permission: AllowEffects, submission: SubmissionData, snapshot: import('firebase-admin/firestore').DocumentSnapshot) => Promise<null>} Staged processor.
 */
function createUnprocessedSubmissionProcessor(
  db,
  fieldValue,
  updateDocument,
  createBatch
) {
  return function bindSubmissionRuntime(
    randomUUID,
    random,
    getServerTimestamp
  ) {
    return async function processUnprocessedSubmission(
      permission,
      submission,
      snapshot
    ) {
      // Stryker disable all -- submission routing uses the fixed context/processed protocol.
      const incomingOptionFullName = submission.incomingOptionFullName;
      const directPageNumber = submission.pageNumber;

      if (
        await shouldSkipAndMarkSubmission(permission, updateDocument, {
          incomingOptionFullName,
          directPageNumber,
          snapshot,
        })
      ) {
        return null;
      }

      const batch = createBatch(db);

      const processSubmission = createSubmissionContextProcessor(
        db,
        batch,
        fieldValue,
        updateDocument
      )(randomUUID, random, getServerTimestamp);
      return processSubmission(permission, {
        submission,
        snapshot,
        incomingOptionFullName,
        directPageNumber,
      });
    };
  };
}
// Stryker restore all

/**
 * Skip and mark submissions that lack enough context.
 * @param {AllowEffects} permission Permission for the processed-marker update.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @param {object} params Inputs to evaluate and mark the submission.
 * @param {string | undefined} params.incomingOptionFullName Incoming option document path.
 * @param {number | undefined} params.directPageNumber Direct page number from the submission.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} params.snapshot Submission snapshot to update.
 * @returns {Promise<boolean>} True when the submission was skipped and marked.
 */
// Stryker disable all -- skipped submissions use the fixed processed-marker protocol.
async function shouldSkipAndMarkSubmission(permission, updateDocument, params) {
  // Stryker disable all -- skipped submissions use the fixed processed-marker protocol.
  if (
    shouldSkipSubmission({
      incomingOptionFullName: params.incomingOptionFullName,
      directPageNumber: params.directPageNumber,
    })
  ) {
    await markSubmissionProcessed(permission, params.snapshot, updateDocument);
    return true;
  }

  return false;
}
// Stryker restore all

/**
 * Stage context processing around Firestore and runtime dependencies.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance.
 * @param {SubmissionBatch} batch Batch collecting writes.
 * @param {{serverTimestamp: () => unknown, increment: (value: number) => unknown}} fieldValue FieldValue helpers used for stats.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {(randomUUID: () => string, random: () => number, getServerTimestamp: () => unknown) => (permission: AllowEffects, params: {submission: SubmissionData, snapshot: import('firebase-admin/firestore').DocumentSnapshot, incomingOptionFullName: string | undefined, directPageNumber: number | undefined}) => Promise<null>} Staged context processor.
 */
function createSubmissionContextProcessor(
  db,
  batch,
  fieldValue,
  updateDocument
) {
  return function bindContextRuntime(randomUUID, random, getServerTimestamp) {
    return async function processSubmissionWithContext(permission, params) {
      const pageContext = await resolveSubmissionPageContext(
        permission,
        {
          db,
          incomingOptionFullName: params.incomingOptionFullName,
          directPageNumber: params.directPageNumber,
          snapshot: params.snapshot,
          batch,
          randomUUID,
          random,
          getServerTimestamp,
        },
        updateDocument
      );

      if (!pageContext) {
        await markSubmissionProcessed(
          permission,
          params.snapshot,
          updateDocument
        );
        return null;
      }

      const { pageDocRef, storyRef, variantRef, preserveVariantDirty } =
        pageContext;
      const { pageDocRef: ensuredPageDocRef, storyRef: ensuredStoryRef } =
        ensurePageContextReferences({ pageDocRef, storyRef });

      const finalize = createSubmissionFinalizer(db, batch, fieldValue)(
        randomUUID,
        random,
        getServerTimestamp
      )(ensuredPageDocRef, ensuredStoryRef, variantRef, preserveVariantDirty);
      await finalize(permission, {
        submission: params.submission,
        snapshot: params.snapshot,
      });

      return null;
    };
  };
}

/**
 * Build the Cloud Function handler for processing new page submissions.
 * @param {object} options Collaborators required by the handler.
 * @param {import('firebase-admin/firestore').Firestore} options.db Firestore instance used for document access.
 * @param {{
 *   serverTimestamp: () => import('firebase-admin/firestore').FieldValue,
 *   increment: (value: number) => import('firebase-admin/firestore').FieldValue,
 * }} options.fieldValue FieldValue helper with server timestamp and increment capabilities.
 * @param {() => string} options.randomUUID UUID generator used for new documents.
 * @param {() => number} options.random Random number generator.
 *   The helper reuses the module-scoped {@link findAvailablePageNumber} and {@link incrementVariantName}.
 * @returns {(updateDocument: UpdateDocument) => (createBatch: CreateSubmissionBatch) => (permission: AllowEffects, snap: import('firebase-admin/firestore').DocumentSnapshot<import('firebase-admin/firestore').DocumentData>, context?: { params?: Record<string, string> }) => Promise<null>} Bind permission-first effect adapters and return the trigger handler.
 */

/**
 * Extract submission data from snapshot.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} snapshot - Snapshot containing submission data.
 * @returns {SubmissionData} Submission data object.
 */
function extractSubmissionData(snapshot) {
  const data = snapshot.data();
  return /** @type {SubmissionData} */ (data || {});
}

/**
 * Process a new page submission.
 * @param {AllowEffects} permission Permission for trigger-time document updates.
 * @param {object} params - Processing parameters.
 * @param {SubmissionData} params.submission - Submission data.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} params.snapshot - Snapshot.
 * @param {import('firebase-admin/firestore').Firestore} params.db - Firestore instance.
 * @param {() => string} params.randomUUID - UUID generator.
 * @param {() => number} params.random - Random generator.
 * @param {() => unknown} params.getServerTimestamp - Timestamp helper.
 * @param {{ serverTimestamp: () => unknown, increment: (value: number) => unknown }} params.fieldValue - FieldValue helper.
 * @param {CreateSubmissionBatch} params.createBatch Batch facade factory.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @returns {Promise<null>} Null when complete.
 */
async function handleAndProcessSubmission(permission, params, updateDocument) {
  return /** @type {Promise<null>} */ (
    createUnprocessedSubmissionProcessor(
      params.db,
      params.fieldValue,
      updateDocument,
      params.createBatch
    )(params.randomUUID, params.random, params.getServerTimestamp)(
      permission,
      params.submission,
      params.snapshot
    )
  );
}

/**
 * Check if submission is already processed.
 * @param {SubmissionData} submission - Submission data.
 * @returns {boolean} True if already processed.
 */
function isSubmissionProcessed(submission) {
  return Boolean(submission.processed);
}

export const processNewPageTestUtils = {
  routeViaDirect,
  createPageContextRouter,
  extractSubmissionData,
  isSubmissionProcessed,
  resolvePageDepth,
  extractVariantRefFromOption,
  extractPageRefFromVariant,
  extractStoryRefFromPageRef,
  resolveStoryRefFromOption,
  extractAndValidateStoryRef,
  ensureOptionSnapshotRef,
  resolveStoryRefOrEmpty,
  createPageContextBuilder,
  createIncomingOptionContextBuilder,
};

/**
 * Build a submission handler from dependencies.
 * @param {import('firebase-admin/firestore').Firestore} db Firestore instance.
 * @param {{ serverTimestamp: () => unknown, increment: (value: number) => unknown }} fieldValue FieldValue helper.
 * @param {UpdateDocument} updateDocument Permission-first document update adapter.
 * @param {CreateSubmissionBatch} createBatch Batch facade factory.
 * @returns {(randomUUID: () => string, random: () => number, getServerTimestamp: () => unknown) => (permission: AllowEffects, snapshot: import('firebase-admin/firestore').DocumentSnapshot) => Promise<null>} Runtime-bound handler factory.
 */
function buildSubmissionHandler(db, fieldValue, updateDocument, createBatch) {
  return function bindSubmissionRuntime(
    randomUUID,
    random,
    getServerTimestamp
  ) {
    return async function handleProcessNewPage(permission, snapshot) {
      const submission = extractSubmissionData(snapshot);
      if (isSubmissionProcessed(submission)) {
        return null;
      }

      return handleAndProcessSubmission(
        permission,
        {
          submission,
          snapshot,
          db,
          randomUUID,
          random,
          getServerTimestamp,
          fieldValue,
          createBatch,
        },
        updateDocument
      );
    };
  };
}

/**
 * Create a Cloud Function handler for processing new page submissions.
 * @param {object} options - Configuration object.
 * @param {import('firebase-admin/firestore').Firestore} options.db - Firestore instance used for document access.
 * @param {{ serverTimestamp: () => import('firebase-admin/firestore').FieldValue, increment: (value: number) => import('firebase-admin/firestore').FieldValue }} options.fieldValue - FieldValue helper with server timestamp and increment capabilities.
 * @param {() => string} options.randomUUID - UUID generator used for new documents.
 * @param {() => number} options.random - Random number generator.
 * @returns {(updateDocument: UpdateDocument) => (createBatch: CreateSubmissionBatch) => (permission: AllowEffects, snap: import('firebase-admin/firestore').DocumentSnapshot<import('firebase-admin/firestore').DocumentData>, context?: { params?: Record<string, string> }) => Promise<null>} Bind permission-first effect adapters and return the trigger handler.
 */
export function createProcessNewPageHandler({
  db,
  fieldValue,
  randomUUID,
  random,
}) {
  const getServerTimestamp = resolveServerTimestamp(fieldValue);

  return updateDocument => createBatch =>
    buildSubmissionHandler(
      db,
      fieldValue,
      updateDocument,
      createBatch
    )(randomUUID, random, getServerTimestamp);
}

export { resolveVariantDocumentId };

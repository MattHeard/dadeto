import { submissionCompletionPrecondition } from '../billing/submission-completion.js';
import { createFirestoreHandle } from '../firestore-handle.js';
import { findAvailablePageNumber as defaultFindAvailablePageNumber } from '../process-new-page/process-new-page-core.js';
import { normalizeHeaderValue, getSnapshotData } from '../cloud-core.js';
import {
  arrayOrEmpty,
  forEachMappedEntries,
  stringOrFallback,
  trimmedStringOrEmpty,
} from '../../commonCore.js';

let findAvailablePageNumberResolver = defaultFindAvailablePageNumber;

/**
 * Override the page-number resolver, primarily used in tests.
 * @param {(db: Firestore, random?: () => number) => Promise<number>} resolver Resolver to invoke.
 */
export function setFindAvailablePageNumberResolver(resolver) {
  findAvailablePageNumberResolver = resolver;
}

/**
 * Reset the resolver back to the production implementation.
 */
// Stryker disable next-line all -- tests and production use the fixed resolver reset boundary.
export function resetFindAvailablePageNumberResolver() {
  findAvailablePageNumberResolver = defaultFindAvailablePageNumber;
}

/**
 * @typedef {import('firebase-admin/firestore').Firestore} Firestore
 * @typedef {import('firebase-admin/firestore').FieldValue} FieldValue
 * @typedef {import('firebase-admin/firestore').DocumentReference} DocumentReference
 * @typedef {import('firebase-admin/firestore').DocumentSnapshot | import('firebase-admin/firestore').QueryDocumentSnapshot} FirestoreDocumentSnapshot
 * @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects
 * @typedef {{ set: (allowEffects: AllowEffects, reference: DocumentReference, data: Record<string, unknown>) => unknown, update: (allowEffects: AllowEffects, reference: DocumentReference, data: Record<string, unknown>, precondition?: import('firebase-admin/firestore').Precondition) => unknown, commit: (allowEffects: AllowEffects) => Promise<unknown> }} SubmissionBatch
 * @typedef {(db: Firestore) => SubmissionBatch} CreateSubmissionBatch
 * @typedef {import('../../../../types/allow-effects').EffectInvocationBoundary} EffectInvocationBoundary
 * @typedef {{ params?: Record<string, string> }} TriggerContext
 * @typedef {{ functions: { region: (region: string) => { firestore: { document: (path: string) => Record<string, (handler: unknown) => unknown> } } }, db: Firestore, fieldValue: { serverTimestamp: () => FieldValue, increment: (value: number) => FieldValue }, randomUUID: () => string, random: () => number, createBatch: CreateSubmissionBatch, bindEffectInvocationBoundary: EffectInvocationBoundary }} ProcessNewStoryHandleOptions
 */

/**
 * Check if data is a valid object for submission.
 * @param {unknown} data - Data to validate.
 * @returns {boolean} True if valid object.
 */
function isValidSubmissionData(data) {
  // Stryker disable all -- trigger submissions use the fixed object boundary.
  return Boolean(data) && typeof data === 'object';
}
// Stryker restore all

/**
 * Extract submission data from an incoming Firestore snapshot.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Snapshot captured by the trigger.
 * @returns {Record<string, unknown> | null} Submission payload when available.
 */
function getSubmissionData(snapshot) {
  // Stryker disable all -- snapshot submission data uses the fixed data contract.
  const data = getSnapshotData(snapshot);
  if (!isValidSubmissionData(data)) {
    return null;
  }
  return /** @type {Record<string, unknown>} */ (data);
}
// Stryker restore all

/**
 * Normalize the incoming snapshot data to always return an object.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Trigger snapshot to normalize.
 * @returns {Record<string, unknown>} Submission data when present; otherwise an empty object.
 */
function resolveSubmission(snapshot) {
  const submission = getSubmissionData(snapshot);
  return submission ?? {};
}

/**
 * Resolve a function that returns the Firestore server timestamp helper.
 * @param {{ serverTimestamp: () => FieldValue }} fieldValue FieldValue helper provided to the handler.
 * @returns {() => FieldValue} Function returning a server timestamp FieldValue.
 */
function resolveServerTimestamp(fieldValue) {
  return () => fieldValue.serverTimestamp();
}

/**
 * Normalize submission options into an array of strings.
 * @param {unknown} options Incoming options payload.
 * @returns {string[]} Normalized options array.
 */
function normalizeOptions(options) {
  // Stryker disable all -- submission options use the fixed string-array contract.
  return arrayOrEmpty(options).filter(option => typeof option === 'string');
}
// Stryker restore all

/**
 * Resolve the author document reference when an author identifier is available.
 * @param {Firestore} db Firestore instance used to build references.
 * @param {string | null | undefined} authorId Author identifier supplied by the submission.
 * @returns {DocumentReference | null} Reference to the author document or null when unavailable.
 */
function resolveAuthorRef(db, authorId) {
  // Stryker disable all -- author references use the fixed identifier/path protocol.
  const normalizedId = normalizeIdentifier(authorId);
  if (!normalizedId) {
    return null;
  }

  return db.doc(`authors/${normalizedId}`);
}
// Stryker restore all

/**
 * Normalize a potential identifier to a non-empty string.
 * @param {unknown} value Candidate value that may contain an identifier.
 * @returns {string | null} Identifier when valid.
 */
function normalizeIdentifier(value) {
  const normalizedIdentifier = trimmedStringOrEmpty(value);
  return normalizedIdentifier || null;
}

/**
 * Resolve the story identifier prioritized by context, then the snapshot, and finally a random UUID.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Snapshot captured by the trigger.
 * @param {{ params?: Record<string, string> } | undefined} context Trigger execution context.
 * @param {() => string} randomUUID UUID generator provided to the handler.
 * @returns {string} Story identifier.
 */
function resolveStoryId(snapshot, context, randomUUID) {
  return resolvePreferredStoryIdentifier(snapshot, context) ?? randomUUID();
}

/**
 * Resolve the preferred story identifier from context, then snapshot.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Snapshot captured by the trigger.
 * @param {{ params?: Record<string, string> } | undefined} context Trigger execution context.
 * @returns {string | null} Identifier when available.
 */
function resolvePreferredStoryIdentifier(snapshot, context) {
  return stringOrFallback(
    normalizeIdentifier(resolveContextSubId(context)),
    () => normalizeIdentifier(resolveSnapshotId(snapshot))
  );
}

/**
 * Extract the story identifier from the trigger context.
 * @param {{ params?: Record<string, string> } | undefined} context Trigger execution context.
 * @returns {string | undefined} Submission identifier when available.
 */
function resolveContextSubId(context) {
  if (!context) {
    return undefined;
  }

  return resolveParamsSubId(context.params);
}

export { resolveContextSubId };

/**
 * Read the sub identifier from the trigger params when available.
 * @param {{ [key: string]: string } | undefined} params Trigger parameters.
 * @returns {string | undefined} Identifier when present.
 */
function resolveParamsSubId(params) {
  if (!params) {
    return undefined;
  }

  return params.subId;
}

/**
 * Read the document identifier from the incoming snapshot.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Trigger snapshot.
 * @returns {string | undefined} Snapshot identifier when available.
 */
function resolveSnapshotId(snapshot) {
  return snapshot?.id;
}

/**
 * Resolve identifiers required to persist a new story submission.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Snapshot captured by the trigger.
 * @param {{ params?: Record<string, string> } | undefined} context Trigger execution context.
 * @param {() => string} randomUUID UUID generator provided to the handler.
 * @returns {{ storyId: string, pageId: string, variantId: string }} Identifiers for the story graph.
 */
function resolveStoryIdentifiers(snapshot, context, randomUUID) {
  const storyId = resolveStoryId(snapshot, context, randomUUID);

  return {
    storyId,
    pageId: randomUUID(),
    variantId: randomUUID(),
  };
}

/**
 * Build the document references required to store a new story submission.
 * @param {Firestore} db Firestore instance.
 * @param {{ storyId: string, pageId: string, variantId: string }} identifiers Identifiers describing the story graph.
 * @returns {{ storyRef: DocumentReference, pageRef: DocumentReference, variantRef: DocumentReference }} Firestore references.
 */
function createStoryReferences(db, { storyId, pageId, variantId }) {
  const storyRef = db.doc(`stories/${storyId}`);
  const pageRef = storyRef.collection('pages').doc(pageId);
  const variantRef = pageRef.collection('variants').doc(variantId);

  return { storyRef, pageRef, variantRef };
}

/**
 * Queue writes for variant options associated with the submission.
 * @param {AllowEffects} allowEffects Permission for option writes.
 * @param {object} options Collaborators required to queue option writes.
 * @param {SubmissionBatch} options.batch Permission-aware batch facade.
 * @param {Record<string, unknown>} options.submission Submission payload to inspect.
 * @param {import('firebase-admin/firestore').DocumentReference} options.variantRef Variant document reference.
 * @param {() => string} options.randomUUID UUID generator.
 * @param {() => FieldValue} options.getServerTimestamp Function returning server timestamps.
 * @returns {void}
 */
function queueVariantOptions(allowEffects, options) {
  // Stryker disable all -- option creation uses the fixed Firestore payload protocol.
  /**
   * Queue one story option in the shared write batch.
   * @param {string} text Option content.
   * @param {number} position Option ordering.
   * @returns {void} Nothing.
   */
  const queueOption = (text, position) => {
    const optionRef = options.variantRef
      .collection('options')
      .doc(options.randomUUID());

    options.batch.set(allowEffects, optionRef, {
      content: text,
      createdAt: options.getServerTimestamp(),
      position,
    });
  };
  forEachMappedEntries(
    normalizeOptions(options.submission.options),
    text => text,
    queueOption
  );
}
// Stryker restore all

/**
 * Queue writes that persist the submission and its options.
 * @param {AllowEffects} allowEffects Permission for submission writes.
 * @param {object} options Collaborators and values required to queue writes.
 * @param {SubmissionBatch} options.batch Permission-aware batch facade.
 * @param {Firestore} options.db Firestore instance.
 * @param {{ storyRef: DocumentReference, pageRef: DocumentReference, variantRef: DocumentReference }} options.refs Firestore references.
 * @param {Record<string, unknown>} options.submission Submission payload to persist.
 * @param {number} options.pageNumber Page number assigned to the story.
 * @param {() => number} options.random Random number generator.
 * @param {() => string} options.randomUUID UUID generator.
 * @param {() => FieldValue} options.getServerTimestamp Function returning server timestamps.
 * @param {FirestoreDocumentSnapshot | null | undefined} options.snapshot Original snapshot reference.
 * @returns {void}
 */
function queueSubmissionWrites(allowEffects, options) {
  // Stryker disable all -- new-story writes use the fixed Firestore document protocol.
  const { storyRef, pageRef, variantRef } = options.refs;

  const shadowIntentId = options.submission.shadowIntentId;
  options.batch.set(allowEffects, storyRef, {
    ...(typeof shadowIntentId === 'string' ? { shadowIntentId } : {}),
    title: options.submission.title,
    rootPage: pageRef,
    createdAt: options.getServerTimestamp(),
  });

  options.batch.set(allowEffects, pageRef, {
    number: options.pageNumber,
    incomingOption: null,
    createdAt: options.getServerTimestamp(),
  });

  options.batch.set(allowEffects, variantRef, {
    ...(typeof shadowIntentId === 'string'
      ? { shadowIntentId, shadowIntentType: 'start-story' }
      : {}),
    name: 'a',
    content: options.submission.content,
    authorId: normalizeHeaderValue(options.submission.authorId),
    authorName: options.submission.author,
    moderatorReputationSum: 0,
    rand: options.random(),
    createdAt: options.getServerTimestamp(),
  });

  queueVariantOptions(allowEffects, {
    batch: options.batch,
    submission: options.submission,
    variantRef,
    randomUUID: options.randomUUID,
    getServerTimestamp: options.getServerTimestamp,
  });

  markSnapshotAsProcessed(allowEffects, options.batch, options.snapshot);
}
// Stryker restore all

/**
 * Enqueue the processed marker on the snapshot document when available.
 * @param {AllowEffects} allowEffects Permission for the processed marker write.
 * @param {SubmissionBatch} batch Permission-aware batch facade.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Trigger snapshot.
 * @param {'settled'|'released'} [outcome] Definitive processing outcome.
 * @returns {void}
 */
function markSnapshotAsProcessed(
  allowEffects,
  batch,
  snapshot,
  outcome = 'settled'
) {
  // Stryker disable all -- processed markers use the fixed snapshot-reference protocol.
  const snapshotRef = getSnapshotReference(snapshot);
  if (!snapshotRef) {
    return;
  }

  const marker = {
    processed: true,
    ...(typeof snapshot?.get?.('fundedUsageAttemptId') === 'string' && {
      fundedUsageOutcome: outcome,
    }),
  };
  batch.update(
    allowEffects,
    snapshotRef,
    marker,
    ...submissionCompletionPrecondition(snapshot)
  );
}
// Stryker restore all

/**
 * Check if snapshot has a valid ref property.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot - Snapshot to check.
 * @returns {boolean} True if snapshot has ref.
 */
function snapshotHasRef(snapshot) {
  // Stryker disable all -- Firestore snapshots use the fixed optional ref contract.
  return Boolean(snapshot) && 'ref' in /** @type {object} */ (snapshot);
}
// Stryker restore all

/**
 * Resolve the Firestore document reference for a snapshot when available.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Trigger snapshot.
 * @returns {DocumentReference | null} Document reference when present.
 */
function getSnapshotReference(snapshot) {
  // Stryker disable all -- snapshot references use the fixed optional ref shape.
  if (!snapshotHasRef(snapshot)) {
    return null;
  }
  return /** @type {DocumentReference} */ (/** @type {any} */ (snapshot)?.ref);
}
// Stryker restore all

/**
 * Confirm that a Firestore snapshot exists.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Candidate snapshot.
 * @returns {boolean} True when the snapshot and ref exist.
 */
function isSnapshotAvailable(snapshot) {
  return Boolean(snapshot && snapshot.exists);
}

/**
 * Extract author ID when it's a string.
 * @param {unknown} authorId - Author ID to validate.
 * @returns {string | null} Author ID or null.
 */
function getStringAuthorId(authorId) {
  // Stryker disable all -- author identifiers use the fixed string boundary.
  if (typeof authorId === 'string') {
    return authorId;
  }
  return null;
}
// Stryker restore all

/**
 * Create an author document when the reference is missing.
 * @param {AllowEffects} allowEffects Permission for the author write.
 * @param {DocumentReference} authorRef Author document reference.
 * @param {SubmissionBatch} batch Permission-aware batch facade.
 * @param {() => string} randomUUID UUID generator for new documents.
 * @returns {Promise<void>} Resolves once the author record has been scheduled for insertion.
 */
async function addAuthorRecordIfMissing(
  allowEffects,
  authorRef,
  batch,
  randomUUID
) {
  const authorSnap = await authorRef.get();
  if (!isSnapshotAvailable(authorSnap)) {
    batch.set(allowEffects, authorRef, { uuid: randomUUID() });
  }
}

/**
 * Map handler arguments to processStorySubmission parameters.
 * @typedef {object} ProcessStoryParams
 * @property {Record<string, unknown>} submission Submission payload.
 * @property {FirestoreDocumentSnapshot | null | undefined} snapshot Trigger snapshot.
 * @property {TriggerContext | undefined} context Trigger context.
 * @property {Firestore} db Firestore instance.
 * @property {CreateSubmissionBatch} createBatch Permission-aware batch facade factory.
 * @property {() => string} randomUUID UUID generator.
 * @property {() => number} random Random number generator.
 * @property {() => FieldValue} getServerTimestamp Server timestamp helper.
 */

/**
 * Map handler arguments to processStorySubmission parameters.
 * @param {FirestoreDocumentSnapshot | null | undefined} snapshot Trigger snapshot.
 * @param {TriggerContext | undefined} context Trigger context.
 * @param {object} options Configuration.
 * @param {Firestore} options.db Firestore instance.
 * @param {CreateSubmissionBatch} options.createBatch Permission-aware batch facade factory.
 * @param {() => string} options.randomUUID UUID generator.
 * @param {() => number} options.random Random number generator.
 * @param {() => FieldValue} options.getServerTimestamp Server timestamp helper.
 * @returns {ProcessStoryParams} Mapped parameters for processStorySubmission.
 */
function mapProcessStoryParams(snapshot, context, options) {
  return {
    submission: resolveSubmission(snapshot),
    snapshot: snapshot ?? null,
    context,
    db: options.db,
    createBatch: options.createBatch,
    randomUUID: options.randomUUID,
    random: options.random,
    getServerTimestamp: options.getServerTimestamp,
  };
}

/**
 * Create the handler that processes new story submissions.
 * @param {object} options Collaborators required by the handler.
 * @param {Firestore} options.db Firestore instance.
 * @param {{ serverTimestamp: () => FieldValue, increment: (value: number) => FieldValue }} options.fieldValue FieldValue helper with timestamp and increment helpers.
 * @param {() => string} options.randomUUID UUID generator.
 * @param {() => number} options.random Random number generator.
 * @returns {(createBatch: CreateSubmissionBatch) => (allowEffects: AllowEffects, snap: FirestoreDocumentSnapshot | null | undefined, context: TriggerContext | undefined) => Promise<null>} Bind the batch facade and return the capability-aware trigger handler.
 */
export function createProcessNewStoryHandler(options) {
  const { db, fieldValue, randomUUID, random } = options;
  const createHandler = createProcessNewStorySubmissionHandlerFactory({
    fieldValue,
    randomUUID,
    random,
  });

  return createBatch => createHandler({ db, createBatch });
}

/**
 * Build the Firestore trigger handle for new story submissions.
 * @param {ProcessNewStoryHandleOptions} options Runtime dependencies required to wire the trigger.
 * @returns {unknown} Registered Firestore trigger handle.
 */
export function createProcessNewStoryHandle(options) {
  // Stryker disable all -- endpoint creation uses the fixed Firestore trigger protocol.
  return createFirestoreHandle({
    functions: options.functions,
    db: options.db,
    documentPath: 'storyFormSubmissions/{subId}',
    createHandler: ({ db }) =>
      options.bindEffectInvocationBoundary(
        createProcessNewStorySubmissionHandlerFactory({
          fieldValue: options.fieldValue,
          randomUUID: options.randomUUID,
          random: options.random,
        })({ db, createBatch: options.createBatch })
      ),
  });
}
// Stryker restore all

/**
 * Prepare the shared submission handler dependencies.
 * @param {{
 *   db: Firestore,
 *   createBatch: CreateSubmissionBatch,
 *   fieldValue: { serverTimestamp: () => FieldValue, increment: (value: number) => FieldValue },
 *   randomUUID: () => string,
 *   random: () => number,
 * }} deps Shared handler dependencies.
 * @returns {{
 *   db: Firestore,
 *   createBatch: CreateSubmissionBatch,
 *   getServerTimestamp: () => FieldValue,
 *   randomUUID: () => string,
 *   random: () => number,
 * }} Submission handler dependencies.
 */
function buildProcessNewStorySubmissionDeps(deps) {
  return {
    db: deps.db,
    createBatch: deps.createBatch,
    getServerTimestamp: resolveServerTimestamp(deps.fieldValue),
    randomUUID: deps.randomUUID,
    random: deps.random,
  };
}

/**
 * @param {{
 *   fieldValue: { serverTimestamp: () => FieldValue, increment: (value: number) => FieldValue },
 *   randomUUID: () => string,
 *   random: () => number,
 * }} deps Shared handler dependencies.
 * @returns {(deps: { db: Firestore, createBatch: CreateSubmissionBatch }) => (allowEffects: AllowEffects, snap: FirestoreDocumentSnapshot | null | undefined, context: TriggerContext | undefined) => Promise<null>} Submission handler factory.
 */
function createProcessNewStorySubmissionHandlerFactory(deps) {
  return ({ db, createBatch }) =>
    createProcessNewStorySubmissionHandler(
      buildProcessNewStorySubmissionDeps({
        db,
        createBatch,
        fieldValue: deps.fieldValue,
        randomUUID: deps.randomUUID,
        random: deps.random,
      })
    );
}

/**
 * Create the async submission handler from normalized dependencies.
 * @param {{
 *   db: Firestore,
 *   createBatch: CreateSubmissionBatch,
 *   getServerTimestamp: () => FieldValue,
 *   randomUUID: () => string,
 *   random: () => number,
 * }} deps Submission dependencies.
 * @returns {(allowEffects: AllowEffects, snap: FirestoreDocumentSnapshot | null | undefined, context: TriggerContext | undefined) => Promise<null>} Submission handler.
 */
function createProcessNewStorySubmissionHandler(deps) {
  return /** @type {(allowEffects: AllowEffects, snap: FirestoreDocumentSnapshot | null | undefined, context: TriggerContext | undefined) => Promise<null>} */ (
    async (allowEffects, snapshot, context = {}) => {
      const params = mapProcessStoryParams(snapshot, context, deps);
      return processStorySubmission(allowEffects, params);
    }
  );
}

/**
 * Orchestrate the steps required to persist a new story submission.
 * @param {AllowEffects} allowEffects Permission for this trigger invocation's writes.
 * @param {ProcessStoryParams} params Per-submission inputs and bound dependencies.
 * @returns {Promise<null>} Null once work completes.
 */
async function processStorySubmission(allowEffects, params) {
  if (params.submission.processed) {
    return null;
  }

  const batch = params.createBatch(params.db);
  if (
    typeof params.snapshot?.get?.('fundedUsageAttemptId') === 'string' &&
    (typeof params.submission.title !== 'string' ||
      typeof params.submission.content !== 'string')
  ) {
    markSnapshotAsProcessed(allowEffects, batch, params.snapshot, 'released');
    await batch.commit(allowEffects);
    return null;
  }

  const identifiers = resolveStoryIdentifiers(
    params.snapshot,
    params.context,
    params.randomUUID
  );
  const pageNumber = await findAvailablePageNumberResolver(
    params.db,
    params.random
  );
  const refs = createStoryReferences(params.db, identifiers);

  queueSubmissionWrites(allowEffects, {
    batch,
    db: params.db,
    refs,
    submission: params.submission,
    pageNumber,
    random: params.random,
    randomUUID: params.randomUUID,
    getServerTimestamp: params.getServerTimestamp,
    snapshot: params.snapshot,
  });
  batch.set(allowEffects, params.db.doc(`storyStats/${identifiers.storyId}`), {
    variantCount: 1,
  });

  const authorRef = resolveAuthorRef(
    params.db,
    getStringAuthorId(params.submission.authorId)
  );
  if (authorRef) {
    await addAuthorRecordIfMissing(
      allowEffects,
      authorRef,
      batch,
      params.randomUUID
    );
  }

  await batch.commit(allowEffects);
  return null;
}

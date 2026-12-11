import { jest } from '@jest/globals';
import {
  incrementVariantName,
  findAvailablePageNumber,
  createProcessNewPageHandler as createProcessNewPageHandlerCore,
  resolveVariantDocumentId,
  processNewPageTestUtils,
} from '../../../../src/core/cloud/process-new-page/process-new-page-core.js';

const allowEffects =
  /** @type {import('../../../../types/allow-effects').AllowEffects} */ (
    /** @type {unknown} */ (Object.freeze({}))
  );
const createSubmissionBatchForTest = db => {
  const batch = db.batch();
  return {
    set: (permission, reference, data) => {
      void permission;
      return batch.set(reference, data);
    },
    update: (permission, reference, data, ...precondition) => {
      void permission;
      return batch.update(reference, data, ...precondition);
    },
    commit: permission => {
      void permission;
      return batch.commit();
    },
  };
};
const createProcessNewPageHandler = (
  options,
  updateDocument = (_permission, document, data) => document.update(data),
  createBatch = createSubmissionBatchForTest
) => createProcessNewPageHandlerCore(options)(updateDocument)(createBatch);

test('incoming option context builder returns null without a story reference', async () => {
  const buildContext =
    processNewPageTestUtils.createIncomingOptionContextBuilder({}, {})(
      () => 0,
      () => 'uuid',
      () => null
    );

  await expect(
    buildContext(allowEffects, {
      validRefs: { variantRef: null, storyRefCandidate: null },
      optionSnap: { data: () => ({}) },
      optionRef: {},
      incomingOptionFullName: 'options/one',
    })
  ).resolves.toBeNull();
});

describe('incrementVariantName', () => {
  it('defaults to a when the input is invalid', () => {
    expect(incrementVariantName(undefined)).toBe('a');
    expect(incrementVariantName('')).toBe('a');
  });

  it('increments alphabetic characters', () => {
    expect(incrementVariantName('a')).toBe('b');
  });

  it('carries over when the string is all z', () => {
    expect(incrementVariantName('zz')).toBe('aaa');
  });
});

describe('findAvailablePageNumber', () => {
  it('returns the candidate when no pages exist', async () => {
    const random = jest.fn(() => 0.4); // candidate becomes 1
    const db = {
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({ empty: true }),
          })),
        })),
      })),
    };

    await expect(findAvailablePageNumber(db, random)).resolves.toBe(1);
  });

  it('recurses when the candidate already exists', async () => {
    const random = jest.fn().mockReturnValueOnce(0.7).mockReturnValue(0.9);
    const get = jest
      .fn()
      .mockResolvedValueOnce({ empty: false })
      .mockResolvedValueOnce({ empty: true });
    const db = {
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({ get })),
        })),
      })),
    };

    await expect(findAvailablePageNumber(db, random)).resolves.toBe(2);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('fails fast when a random generator is missing', async () => {
    await expect(findAvailablePageNumber({}, 'not-a-function')).rejects.toThrow(
      'random must be a function'
    );
  });
});

describe('process new page defensive helpers', () => {
  it('handles absent reference chains and option snapshots', async () => {
    expect(
      processNewPageTestUtils.extractVariantRefFromOption(null)
    ).toBeNull();
    expect(processNewPageTestUtils.extractPageRefFromVariant(null)).toBeNull();
    expect(processNewPageTestUtils.extractStoryRefFromPageRef(null)).toBeNull();
    expect(processNewPageTestUtils.resolveStoryRefFromOption(null)).toEqual({
      variantRef: null,
      pageRef: null,
      storyRef: null,
    });

    const ref = { path: 'options/1', parent: null };
    const snapshot = {};
    expect(processNewPageTestUtils.ensureOptionSnapshotRef(snapshot, ref)).toBe(
      snapshot
    );
    expect(snapshot.ref).toBe(ref);
    expect(
      processNewPageTestUtils.ensureOptionSnapshotRef(snapshot, 'other')
    ).toBe(snapshot);
    expect(() => processNewPageTestUtils.resolveStoryRefOrEmpty(null)).toThrow(
      'storyRef.collection must be a function'
    );
    expect(
      processNewPageTestUtils.extractAndValidateStoryRef({ ref: null })
    ).toBeNull();
    expect(
      processNewPageTestUtils.extractSubmissionData({ data: () => null })
    ).toEqual({});
    await expect(
      processNewPageTestUtils.routeViaDirect(allowEffects, {
        db: {},
        directPageNumber: undefined,
        snapshot: {},
        updateDocument: jest.fn(),
      })
    ).resolves.toBeNull();
  });

  it('creates page contexts without a source variant reference', async () => {
    const batch = { set: jest.fn(), update: jest.fn() };
    const pageDocRef = { id: 'page-1' };
    const storyRef = {
      collection: jest.fn(() => ({ doc: jest.fn(() => pageDocRef) })),
    };
    const db = {
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({ empty: true }),
          })),
        })),
      })),
    };

    const optionRef = { path: 'options/1', parent: null };
    const buildPageContext = processNewPageTestUtils.createPageContextBuilder(
      db,
      batch
    )(
      () => 0,
      () => 'page-1',
      () => 'ts'
    );

    await expect(
      buildPageContext(allowEffects, {
        storyRef,
        optionRef,
        incomingOptionFullName: 'options/1',
      })
    ).resolves.toEqual({
      pageDocRef,
      pageNumber: 1,
      preserveVariantDirty: true,
    });
    expect(batch.set).toHaveBeenCalledWith(allowEffects, pageDocRef, {
      number: 1,
      incomingOption: 'options/1',
      createdAt: 'ts',
    });
    expect(batch.update).toHaveBeenCalledWith(allowEffects, optionRef, {
      targetPage: pageDocRef,
    });
    expect(batch.update).toHaveBeenCalledTimes(1);
  });
});

describe('resolveVariantDocumentId', () => {
  const randomUUID = jest.fn(() => 'random-id');

  afterEach(() => {
    randomUUID.mockClear();
  });

  it('returns the snapshot id when available', () => {
    const result = resolveVariantDocumentId({ id: 'existing-id' }, randomUUID);
    expect(result).toBe('existing-id');
    expect(randomUUID).not.toHaveBeenCalled();
  });

  it('falls back to the random generator when the snapshot is missing', () => {
    const result = resolveVariantDocumentId(undefined, randomUUID);
    expect(result).toBe('random-id');
    expect(randomUUID).toHaveBeenCalledTimes(1);
  });
});

/**
 * Create a mock Firestore batch for writes.
 * @returns {{set: jest.Mock, update: jest.Mock, commit: jest.Mock}} Batch helpers.
 */
function createBatch() {
  return {
    set: jest.fn(),
    update: jest.fn(),
    commit: jest.fn().mockResolvedValue(undefined),
  };
}

/**
 * Build a fake variants collection for hierarchy tests.
 * @param {{existingName: string|null, variantDoc: object}} root0 Arguments for the collection mock.
 * @param {string|null} root0.existingName Upgrade target name, if any.
 * @param {object} root0.variantDoc Variant document to expose.
 * @returns {{parent: null, orderBy: (...args: never[]) => unknown, doc: (...args: never[]) => unknown}} Mock collection API.
 */
function createVariantCollection({ existingName = null, variantDoc }) {
  return {
    parent: null,
    orderBy: jest.fn(() => ({
      limit: jest.fn(() => ({
        get: jest.fn().mockImplementation(async () => {
          if (existingName === null) {
            return { empty: true, docs: [] };
          }

          return {
            empty: false,
            docs: [
              {
                data: () => ({ name: existingName }),
              },
            ],
          };
        }),
      })),
    })),
    doc: jest.fn(() => variantDoc),
  };
}

/**
 * Build a variant document that tracks option fixtures.
 * @param {{optionDocs: object[]}} root0 Argument bundle for option doc tracking.
 * @param {object[]} root0.optionDocs Array that receives created option docs.
 * @returns {{id: string, path: string, parent: object|null, collection: (...args: never[]) => unknown}} Variant doc.
 */
function createVariantDoc({ optionDocs }) {
  const variantDoc = {
    id: 'variant-doc',
    path: 'variants/variant-doc',
    parent: null,
    collection: jest.fn(() => ({
      doc: jest.fn(id => {
        const optionDoc = { id, path: `variants/variant-doc/options/${id}` };
        optionDocs.push(optionDoc);
        return optionDoc;
      }),
    })),
  };

  return variantDoc;
}

/**
 * Create a fake story hierarchy with optional existing variant/page state.
 * @param {{existingVariantName?: string|null, optionDocs: object[], pageSnapshotNumber?: number}} root0 Configuration for the hierarchy.
 * @param {string|null} root0.existingVariantName Existing variant name to simulate.
 * @param {object[]} root0.optionDocs Mutable array for option documents.
 * @param {number|undefined} root0.pageSnapshotNumber Optional snapshot number for the current page.
 * @returns {{
 *   storyRef: object,
 *   pageDocRef: object,
 *   variantDoc: object,
 *   variantsCollection: object
 * }} Story hierarchy fixtures.
 */
function createStoryHierarchy({
  existingVariantName = null,
  optionDocs,
  pageSnapshotNumber,
}) {
  const storyRef = {
    id: 'story-123',
    collection: jest.fn(() => ({ doc: jest.fn() })),
  };

  const variantDoc = createVariantDoc({ optionDocs });
  const variantsCollection = createVariantCollection({
    existingName: existingVariantName,
    variantDoc,
  });

  const pageDocRef = {
    collection: jest.fn(name => {
      if (name === 'variants') {
        return variantsCollection;
      }
      throw new Error(`Unexpected collection request: ${name}`);
    }),
    parent: { parent: storyRef },
  };

  if (typeof pageSnapshotNumber === 'number') {
    pageDocRef.get = jest.fn().mockResolvedValue({
      exists: true,
      data: () => ({ number: pageSnapshotNumber }),
    });
  }

  variantsCollection.parent = pageDocRef;
  variantDoc.parent = variantsCollection;

  return { storyRef, pageDocRef, variantDoc, variantsCollection };
}

/**
 * Create an author document mock.
 * @param {{exists: boolean}} root0 Author metadata.
 * @param {boolean} root0.exists Whether the doc should pretend to exist.
 * @returns {{id: string, path: string, get: jest.Mock}} Author document reference.
 */
function createAuthorDoc({ exists }) {
  return {
    id: 'author-1',
    path: 'authors/author-1',
    get: jest.fn().mockResolvedValue({ exists }),
  };
}

const fieldValue = {
  serverTimestamp: jest.fn(() => 'ts'),
  increment: jest.fn(value => `inc:${value}`),
};

describe('createProcessNewPageHandler', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns early when the submission is already processed', async () => {
    const handler = createProcessNewPageHandler({
      db: { doc: jest.fn(), batch: jest.fn(() => createBatch()) },
      fieldValue,
      randomUUID: () => 'uuid',
      random: Math.random,
    });

    const snapshot = { data: () => ({ processed: true }) };

    await expect(handler(allowEffects, snapshot)).resolves.toBeNull();
  });

  it.each([undefined, 'marketingShadowAttemptId', 'fundedUsageAttemptId'])(
    'marks a skipped submission with funding marker %s',
    async markerField => {
      const updateDocument = jest.fn((_permission, document, data) =>
        document.update(data)
      );
      const snapshot = {
        ref: { update: jest.fn() },
        updateTime: 'submission-v1',
        get: key => (key === markerField ? 'attempt' : undefined),
        data: () => ({ processed: false }),
      };
      const db = {
        doc: jest.fn(),
        batch: jest.fn(() => createBatch()),
      };

      const handler = createProcessNewPageHandler(
        {
          db,
          fieldValue,
          randomUUID: () => 'uuid',
          random: Math.random,
        },
        updateDocument
      );

      await handler(allowEffects, snapshot);
      const marker = {
        processed: true,
        ...(markerField === 'marketingShadowAttemptId' && {
          marketingShadowOutcome: 'released',
        }),
        ...(markerField === 'fundedUsageAttemptId' && {
          fundedUsageOutcome: 'released',
        }),
      };
      expect(updateDocument).toHaveBeenCalledWith(
        allowEffects,
        snapshot.ref,
        marker,
        ...(markerField === 'fundedUsageAttemptId'
          ? [{ lastUpdateTime: snapshot.updateTime }]
          : [])
      );
      expect(snapshot.ref.update).toHaveBeenCalledWith(marker);
      expect(db.batch).not.toHaveBeenCalled();
    }
  );

  it('creates a new variant for a direct page submission', async () => {
    const optionDocs = [];
    const { pageDocRef } = createStoryHierarchy({ optionDocs });

    const batch = createBatch();

    const authorDoc = createAuthorDoc({ exists: false });

    const db = {
      doc: jest.fn(path => {
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        if (path.startsWith('authors/')) {
          return authorDoc;
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => batch),
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({
              empty: false,
              docs: [{ ref: pageDocRef }],
            }),
          })),
        })),
      })),
    };

    const randomUUID = jest
      .fn()
      .mockReturnValueOnce('option-1')
      .mockReturnValueOnce('option-2')
      .mockReturnValue('uuid-fallback');

    const batchPermissions = [];
    const createBatchFactorySpy = jest.fn(db => {
      const batchFacade = createSubmissionBatchForTest(db);
      return {
        set(permission, reference, data) {
          batchPermissions.push(permission);
          return batchFacade.set(permission, reference, data);
        },
        update(permission, reference, data, ...precondition) {
          batchPermissions.push(permission);
          return batchFacade.update(
            permission,
            reference,
            data,
            ...precondition
          );
        },
        commit(permission) {
          batchPermissions.push(permission);
          return batchFacade.commit(permission);
        },
      };
    });
    const handler = createProcessNewPageHandler(
      {
        db,
        fieldValue,
        randomUUID,
        random: jest.fn(() => 0.25),
      },
      undefined,
      createBatchFactorySpy
    );

    const snapshot = {
      ref: { id: 'submission-123', update: jest.fn() },
      updateTime: 'submission-v1',
      get: key =>
        key === 'fundedUsageAttemptId' ? 'funded-attempt' : undefined,
      data: () => ({
        pageNumber: 5,
        shadowIntentId: 'page-correlation',
        processed: false,
        authorId: 'author-1',
        author: 'Author Name',
        content: 'Story content',
        options: ['Option A', 'Option B'],
      }),
    };

    await handler(allowEffects, snapshot);
    expect(createBatchFactorySpy).toHaveBeenCalledWith(db);
    expect(batchPermissions.length).toBeGreaterThan(0);
    expect(
      batchPermissions.every(permission => permission === allowEffects)
    ).toBe(true);

    const variantWrite = batch.set.mock.calls.find(
      ([, payload]) => payload && typeof payload.name === 'string'
    );
    expect(variantWrite?.[1]).toMatchObject({
      name: 'a',
      shadowIntentId: 'page-correlation',
      shadowIntentType: 'write-story-page',
      content: 'Story content',
      authorId: 'author-1',
      authorName: 'Author Name',
      rand: 0.25,
      createdAt: 'ts',
      treeVisibilitySum: 1,
      targetTreeWeightsDirty: false,
    });
    expect(batch.set).toHaveBeenCalledWith(optionDocs[0], {
      content: 'Option A',
      createdAt: 'ts',
      position: 0,
    });
    expect(batch.set).toHaveBeenCalledWith(optionDocs[1], {
      content: 'Option B',
      createdAt: 'ts',
      position: 1,
    });
    const variantWriteIndex = batch.set.mock.calls.findIndex(
      ([, payload]) => payload && payload.name === 'a'
    );
    const statsUpdateIndex = batch.update.mock.calls.findIndex(
      ([ref]) => ref.path === 'storyStats/story-123'
    );
    const processedUpdateIndex = batch.update.mock.calls.findIndex(
      ([ref, payload]) => ref === snapshot.ref && payload.processed === true
    );
    const authorWriteIndex = batch.set.mock.calls.findIndex(
      ([ref]) => ref === authorDoc
    );
    const writeOrder = [
      batch.set.mock.invocationCallOrder[variantWriteIndex],
      batch.update.mock.invocationCallOrder[statsUpdateIndex],
      batch.update.mock.invocationCallOrder[processedUpdateIndex],
      batch.set.mock.invocationCallOrder[authorWriteIndex],
      batch.commit.mock.invocationCallOrder[0],
    ];
    expect(writeOrder).toEqual(
      [...writeOrder].sort((left, right) => left - right)
    );
    expect(batch.update).toHaveBeenCalledWith(
      snapshot.ref,
      { processed: true, fundedUsageOutcome: 'settled' },
      { lastUpdateTime: snapshot.updateTime }
    );
    expect(db.doc).toHaveBeenCalledWith('storyStats/story-123');
    expect(authorDoc.get).toHaveBeenCalled();
    expect(batch.set).toHaveBeenCalledWith(authorDoc, {
      uuid: 'uuid-fallback',
    });
    expect(batch.commit).toHaveBeenCalled();
    expect(optionDocs).toHaveLength(2);
  });
});

describe('createProcessNewPageHandler author submissions', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('does nothing when the author document already exists', async () => {
    const optionDocs = [];
    const { pageDocRef } = createStoryHierarchy({ optionDocs });
    const batch = createBatch();
    const authorDoc = createAuthorDoc({ exists: true });

    const db = {
      doc: jest.fn(path => {
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        if (path.startsWith('authors/')) {
          return authorDoc;
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => batch),
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({
              empty: false,
              docs: [{ ref: pageDocRef }],
            }),
          })),
        })),
      })),
    };

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID: jest.fn().mockReturnValue('uuid'),
      random: jest.fn(() => 0.3),
    });

    const snapshot = {
      ref: { id: 'submission-xyz', update: jest.fn() },
      data: () => ({
        pageNumber: 5,
        processed: false,
        authorId: 'author-1',
        author: 'Author Name',
        content: 'Story content',
        options: ['Option X'],
      }),
    };

    await handler(allowEffects, snapshot);

    expect(authorDoc.get).toHaveBeenCalled();
    expect(batch.set).not.toHaveBeenCalledWith(authorDoc, expect.anything());
  });

  it('marks direct page submissions as processed when no match is found', async () => {
    const batch = createBatch();
    const db = {
      doc: jest.fn(path => {
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => batch),
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({ empty: true }),
          })),
        })),
      })),
    };

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID: () => 'uuid',
      random: jest.fn(() => 0.5),
    });

    const snapshot = {
      ref: { update: jest.fn() },
      data: () => ({ pageNumber: 42, processed: false }),
    };

    await expect(handler(allowEffects, snapshot)).resolves.toBeNull();
    expect(snapshot.ref.update).toHaveBeenCalledWith({ processed: true });
    snapshot.get = name => (name === 'requestFingerprint' ? 'key' : undefined);
    snapshot.updateTime = 'keyed-version';
    snapshot.ref.update.mockClear();
    await handler(allowEffects, snapshot);
    expect(snapshot.ref.update).toHaveBeenCalledTimes(1);
  });

  it('marks incoming option submissions as processed when the option doc is missing', async () => {
    const optionRef = {
      get: jest.fn().mockResolvedValue({ exists: false }),
    };

    const db = {
      doc: jest.fn(path => {
        if (path === 'incoming/options/missing') {
          return optionRef;
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => createBatch()),
    };

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID: jest.fn(() => 'uuid'),
      random: jest.fn(() => 0.15),
    });

    const snapshot = {
      ref: { update: jest.fn() },
      data: () => ({
        incomingOptionFullName: 'incoming/options/missing',
        processed: false,
      }),
    };

    await expect(handler(allowEffects, snapshot)).resolves.toBeNull();
    expect(optionRef.get).toHaveBeenCalled();
    expect(snapshot.ref.update).toHaveBeenCalledWith({ processed: true });
    snapshot.get = name => (name === 'requestFingerprint' ? 'key' : undefined);
    snapshot.updateTime = 'keyed-version';
    snapshot.ref.update.mockClear();
    await handler(allowEffects, snapshot);
    expect(snapshot.ref.update).toHaveBeenCalledTimes(1);
  });

  it('updates existing option submissions by reusing the target page', async () => {
    const optionDocs = [];
    const { pageDocRef, variantDoc } = createStoryHierarchy({
      optionDocs,
      pageSnapshotNumber: 9,
    });

    const variantRef = Object.assign(variantDoc, {
      update: jest.fn(),
    });

    const optionCollection = { parent: variantRef };
    const optionRef = {
      get: jest.fn().mockResolvedValue({
        exists: true,
        data: () => ({ targetPage: pageDocRef }),
      }),
      parent: optionCollection,
    };

    const batch = createBatch();
    const authorDoc = createAuthorDoc({ exists: true });

    const db = {
      doc: jest.fn(path => {
        if (path === 'incoming/options/opt') {
          return optionRef;
        }
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        if (path.startsWith('authors/')) {
          return authorDoc;
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => batch),
    };

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID: jest.fn(() => 'uuid'),
      random: jest.fn(() => 0.1),
    });

    const snapshot = {
      ref: { id: 'submission-456', update: jest.fn() },
      data: () => ({
        incomingOptionFullName: 'incoming/options/opt',
        processed: false,
        content: 'More content',
      }),
    };

    await handler(allowEffects, snapshot);

    expect(optionRef.get).toHaveBeenCalled();
    expect(pageDocRef.get).toHaveBeenCalled();
    expect(batch.update).toHaveBeenCalledWith(variantRef, { dirty: null });
    expect(batch.commit).toHaveBeenCalled();
  });
});

describe('createProcessNewPageHandler option submissions', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('reuses an existing target page when the snapshot lacks a page number', async () => {
    const optionDocs = [];
    const { storyRef, pageDocRef, variantDoc } = createStoryHierarchy({
      optionDocs,
    });

    pageDocRef.get = jest.fn().mockResolvedValue({
      exists: true,
      data: () => ({}),
    });

    const optionRef = {
      get: jest.fn().mockResolvedValue({
        exists: true,
        data: () => ({ targetPage: pageDocRef }),
      }),
      parent: { parent: variantDoc },
    };

    const batch = createBatch();
    const db = {
      doc: jest.fn(path => {
        if (path === 'incoming/options/existing-target') {
          return optionRef;
        }
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => batch),
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({ empty: true, docs: [] }),
          })),
        })),
      })),
    };

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID: jest.fn(() => 'uuid'),
      random: jest.fn(() => 0.25),
    });

    const snapshot = {
      ref: { id: 'submission-999', update: jest.fn() },
      data: () => ({
        incomingOptionFullName: 'incoming/options/existing-target',
        processed: false,
        content: 'Keep existing',
        options: ['Option A'],
      }),
    };

    await expect(handler(allowEffects, snapshot)).resolves.toBeNull();

    expect(pageDocRef.get).toHaveBeenCalled();
    expect(storyRef.collection).not.toHaveBeenCalledWith('pages');
    expect(optionDocs).toHaveLength(1);
    expect(batch.commit).toHaveBeenCalled();
  });

  it('creates a page when option submissions lack a target page', async () => {
    const optionDocs = [];
    const { storyRef, pageDocRef, variantDoc, variantsCollection } =
      createStoryHierarchy({ optionDocs });

    const createdPages = [];
    const pageCollection = {
      doc: jest.fn(id => {
        const variantDoc = createVariantDoc({ optionDocs });
        const variantsCollection = createVariantCollection({
          existingName: null,
          variantDoc,
        });

        const docRef = {
          id,
          path: `pages/${id}`,
          parent: { parent: storyRef },
          collection: jest.fn(name => {
            if (name === 'variants') {
              variantsCollection.parent = docRef;
              variantDoc.parent = variantsCollection;
              return variantsCollection;
            }
            throw new Error(`Unexpected collection request: ${name}`);
          }),
        };

        createdPages.push(docRef);
        return docRef;
      }),
    };

    storyRef.collection.mockReturnValue(pageCollection);

    const optionRef = {
      get: jest.fn().mockResolvedValue({ exists: true, data: () => ({}) }),
      parent: {
        parent: variantDoc,
      },
    };

    variantsCollection.parent = pageDocRef;
    pageDocRef.parent = { parent: storyRef };

    const db = {
      doc: jest.fn(path => {
        if (path === 'incoming/options/opt-two') {
          return optionRef;
        }
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => createBatch()),
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({ empty: true, docs: [] }),
          })),
        })),
      })),
    };

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID: jest.fn(() => 'generated'),
      random: jest.fn(() => 0.3),
    });

    const snapshot = {
      ref: { id: 'submission-789', update: jest.fn() },
      data: () => ({
        incomingOptionFullName: 'incoming/options/opt-two',
        processed: false,
        options: ['Keep original'],
        author: 'Writer',
      }),
    };

    await handler(allowEffects, snapshot);

    expect(createdPages).toHaveLength(1);
    expect(storyRef.collection).toHaveBeenCalledWith('pages');
  });
});

describe('createProcessNewPageHandler replacement pages', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('creates a page when option submissions lack a target page', async () => {
    const optionDocs = [];
    const { storyRef, pageDocRef, variantDoc, variantsCollection } =
      createStoryHierarchy({ optionDocs });

    const createdPages = [];
    const pageCollection = {
      doc: jest.fn(id => {
        const variantDoc = createVariantDoc({ optionDocs });
        const variantsCollection = createVariantCollection({
          existingName: null,
          variantDoc,
        });

        const docRef = {
          id,
          path: `pages/${id}`,
          parent: { parent: storyRef },
          collection: jest.fn(name => {
            if (name === 'variants') {
              variantsCollection.parent = docRef;
              variantDoc.parent = variantsCollection;
              return variantsCollection;
            }
            throw new Error(`Unexpected collection request: ${name}`);
          }),
        };

        createdPages.push(docRef);
        return docRef;
      }),
    };

    storyRef.collection.mockReturnValue(pageCollection);

    const optionRef = {
      get: jest.fn().mockResolvedValue({ exists: true, data: () => ({}) }),
      parent: {
        parent: variantDoc,
      },
    };

    variantsCollection.parent = pageDocRef;
    pageDocRef.parent = { parent: storyRef };

    const db = {
      doc: jest.fn(path => {
        if (path === 'incoming/options/no-random') {
          return optionRef;
        }
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => createBatch()),
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({ empty: true, docs: [] }),
          })),
        })),
      })),
    };

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID: jest.fn(() => 'generated'),
      random: jest.fn(() => 0.33),
    });

    const snapshot = {
      ref: { id: 'submission-890', update: jest.fn() },
      data: () => ({
        incomingOptionFullName: 'incoming/options/no-random',
        processed: false,
        options: ['Keep original'],
        author: 'Writer',
      }),
    };

    await handler(allowEffects, snapshot);

    expect(createdPages).toHaveLength(1);
    expect(storyRef.collection).toHaveBeenCalledWith('pages');
  });
});

describe('createProcessNewPageHandler recovery paths', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('recovers when reading a target page fails by creating a replacement page', async () => {
    const optionDocs = [];
    const { storyRef, variantDoc } = createStoryHierarchy({
      optionDocs,
    });

    const createdPages = [];
    storyRef.collection.mockImplementation(name => {
      if (name !== 'pages') {
        throw new Error(`Unexpected collection request: ${name}`);
      }
      return {
        doc: jest.fn(id => {
          const newVariantDoc = createVariantDoc({ optionDocs });
          const newVariantsCollection = createVariantCollection({
            existingName: null,
            variantDoc: newVariantDoc,
          });

          const docRef = {
            id,
            path: `pages/${id}`,
            parent: { parent: storyRef },
            collection: jest.fn(collectionName => {
              if (collectionName !== 'variants') {
                throw new Error(
                  `Unexpected collection request: ${collectionName}`
                );
              }
              newVariantsCollection.parent = docRef;
              newVariantDoc.parent = newVariantsCollection;
              return newVariantsCollection;
            }),
          };

          createdPages.push(docRef);
          return docRef;
        }),
      };
    });

    const targetPage = {
      get: jest.fn().mockRejectedValue(new Error('unavailable')),
    };

    const optionRef = {
      get: jest.fn().mockResolvedValue({
        exists: true,
        data: () => ({ targetPage }),
      }),
      parent: { parent: variantDoc },
    };

    const batch = createBatch();
    const db = {
      doc: jest.fn(path => {
        if (path === 'incoming/options/error-target') {
          return optionRef;
        }
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => batch),
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({ empty: true, docs: [] }),
          })),
        })),
      })),
    };

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID: jest.fn(() => 'generated'),
      random: jest.fn(() => 0.6),
    });

    const snapshot = {
      ref: { id: 'submission-111', update: jest.fn() },
      data: () => ({
        incomingOptionFullName: 'incoming/options/error-target',
        processed: false,
      }),
    };

    await handler(allowEffects, snapshot);

    expect(targetPage.get).toHaveBeenCalled();
    expect(batch.update).toHaveBeenCalledWith(optionRef, {
      targetPage: expect.objectContaining({ id: 'generated' }),
    });
    expect(batch.update).toHaveBeenCalledWith(variantDoc, { dirty: true });
    expect(batch.update).not.toHaveBeenCalledWith(variantDoc, { dirty: null });
    expect(createdPages).toHaveLength(1);
  });

  it('throws when the resolved page reference lacks a collection helper', async () => {
    const db = {
      doc: jest.fn(path => {
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        throw new Error(`Unexpected doc request: ${path}`);
      }),
      batch: jest.fn(() => createBatch()),
      collectionGroup: jest.fn(() => ({
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: jest.fn().mockResolvedValue({
              empty: false,
              docs: [
                {
                  ref: {
                    parent: {
                      parent: {
                        collection: jest.fn(() => ({ doc: jest.fn() })),
                      },
                    },
                  },
                },
              ],
            }),
          })),
        })),
      })),
    };

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID: () => 'uuid',
      random: jest.fn(() => 0.2),
    });

    const snapshot = {
      ref: { update: jest.fn() },
      data: () => ({ pageNumber: 8, processed: false }),
    };

    await expect(handler(allowEffects, snapshot)).rejects.toEqual(
      new TypeError('pageDocRef.collection must be a function')
    );
  });

  it('increments variant names and falls back to randomUUID when snapshots lack identifiers', async () => {
    const optionDocs = [];
    const { pageDocRef, variantDoc } = createStoryHierarchy({
      existingVariantName: 'd',
      optionDocs,
      pageSnapshotNumber: 4,
    });

    const optionRef = {
      get: jest.fn().mockResolvedValue({
        exists: true,
        data: () => ({ targetPage: pageDocRef }),
      }),
      parent: { parent: variantDoc },
    };

    const batch = createBatch();

    const db = {
      doc: jest.fn(path => {
        if (path === 'incoming/options/preserved') {
          return optionRef;
        }
        if (path.startsWith('storyStats/')) {
          return { path };
        }
        throw new Error(`Unexpected doc path: ${path}`);
      }),
      batch: jest.fn(() => batch),
    };

    const randomUUID = jest.fn(() => 'generated-id');

    const handler = createProcessNewPageHandler({
      db,
      fieldValue,
      randomUUID,
      random: jest.fn(() => 0.75),
    });

    const snapshot = {
      ref: { update: jest.fn() },
      data: () => ({
        incomingOptionFullName: 'incoming/options/preserved',
        processed: false,
        content: 'Story text',
        options: 'not-an-array',
      }),
    };

    await handler(allowEffects, snapshot);

    const variantCall = batch.set.mock.calls.find(
      ([, payload]) =>
        payload && Object.prototype.hasOwnProperty.call(payload, 'name')
    );

    expect(variantCall?.[1].name).toBe('e');
    expect(variantCall?.[1].incomingOption).toBe('incoming/options/preserved');
    expect(randomUUID).toHaveBeenCalled();
    expect(optionDocs).toHaveLength(0);
  });
});

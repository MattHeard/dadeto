import { expect, jest, test } from '@jest/globals';
import { parseAtlasResearchJourneyArgs as parse } from '../../src/logic/boundary/local/atlas-journey.js';
import {
  runJourney,
  journeyProposal,
} from '../../src/logic/core/local/atlas-journey.js';

const required = ['--bundle', 'bundle.json', '--author-id', 'author'];
const proposal = { id: 'id', authorId: 'author', createdAt: 'now' };
test('uses defaults only for omitted attribution', () => {
  const defaults = {
    randomId: jest.fn(() => 'id'),
    nowIso: jest.fn(() => 'now'),
  };
  const full = parse([
    ...required,
    '--design-id',
    'explicit',
    '--agent-id',
    'agent',
    '--created-at',
    'then',
  ]);
  expect(full).toEqual({
    valid: true,
    options: {
      bundle: 'bundle.json',
      ['author_id']: 'author',
      ['design_id']: 'explicit',
      ['agent_id']: 'agent',
      ['created_at']: 'then',
    },
  });
  expect(journeyProposal(full.options, defaults)).toEqual({
    authorId: 'author',
    id: 'explicit',
    agentId: 'agent',
    createdAt: 'then',
  });
  expect(defaults.randomId).not.toHaveBeenCalled();
  expect(defaults.nowIso).not.toHaveBeenCalled();
  expect(journeyProposal(parse(required).options, defaults)).toEqual(proposal);
});

test.each([
  [[], 'bundle-and-author-required'],
  [required.slice(0, 2), 'bundle-and-author-required'],
  [required.slice(2), 'bundle-and-author-required'],
  [['--other', 'value'], 'unknown-option'],
  [['--bundle'], 'option-value-required'],
  [['--bundle', ''], 'option-value-required'],
  [['--bundle', '--other'], 'option-value-required'],
  [[...required, '--bundle', 'other'], 'duplicate-option'],
])('rejects invalid arguments %j', (args, code) => {
  expect(parse(args)).toEqual({ valid: false, errors: [{ code }] });
});

const permission = {};
const candidate = {
  identityStatus: 'resolved',
  canonicalMechanismId: 'canonical',
  legacyMechanismId: 'mechanism',
  model: 'test',
};
const page = {
  valid: true,
  mechanism: { id: 'mechanism' },
  items: [{ id: 'one' }],
  totalItems: 1,
  snapshotId: 's',
  warnings: [{ code: 'warning' }],
  nextCursor: null,
  continuationCursor: null,
  contextStatus: 'complete',
};
const design = { id: 'draft' };
const cursor = { snapshotId: 's', offset: 1, windowStart: 0, windowEnd: 2 };
const refusal = { valid: false, errors: [{ code: 'refused' }] };
const throwing = async () => {
  throw new Error('private');
};
const run = (overrides = {}) =>
  runJourney(
    permission,
    {
      discover: () => ({ valid: true, candidates: [candidate] }),
      readContextSnapshot: async () => page,
      proposeDesign: () => ({ valid: true, design }),
      submitExperimentDesign: async () => ({ valid: true }),
      ...overrides,
    },
    proposal
  );
const failed = (code, attempts = []) => ({
  valid: false,
  errors: [{ code }],
  attempts,
});
const attempt = code => ({ code, mechanismId: 'mechanism' });
const exhausted = code =>
  failed('no-evidence-sensitive-design', [attempt(code)]);

test('preserves discovery refusal and distinguishes empty discovery', async () => {
  expect(await run({ discover: () => refusal })).toBe(refusal);
  expect(
    await run({ discover: () => ({ valid: true, candidates: [] }) })
  ).toEqual(failed('no-eligible-research-candidates'));
});

test('paginates a stable snapshot and submits the first eligible design', async () => {
  const discover = jest.fn(() => ({
    valid: true,
    candidates: [
      { ...candidate, identityStatus: 'unresolved' },
      candidate,
      candidate,
    ],
  }));
  const readContextSnapshot = jest
    .fn()
    .mockResolvedValueOnce({ ...page, totalItems: 2, nextCursor: cursor })
    .mockResolvedValueOnce({ ...page, totalItems: 2, items: [{ id: 'two' }] });
  const proposeDesign = jest.fn(() => ({ valid: true, design }));
  const submitExperimentDesign = jest.fn(async () => ({ valid: true }));
  const result = await run({
    discover,
    readContextSnapshot,
    proposeDesign,
    submitExperimentDesign,
  });
  expect(discover).toHaveBeenCalledWith({ pageSize: 100 });
  const query = {
    mechanismId: 'mechanism',
    maxDepth: 4,
    pageSize: 100,
    maxItems: 1000,
  };
  expect(readContextSnapshot.mock.calls).toEqual([
    [permission, query],
    [permission, { ...query, cursor }],
  ]);
  expect(proposeDesign).toHaveBeenCalledWith(
    candidate,
    { ...page, totalItems: 2, items: [{ id: 'one' }, { id: 'two' }] },
    proposal
  );
  expect(submitExperimentDesign.mock.calls).toEqual([[permission, design]]);
  expect(result).toEqual({
    valid: true,
    candidate,
    context: { itemCount: 2, snapshotId: 's', warnings: page.warnings },
    design,
    submission: { valid: true, bundleVersion: 7 },
    discovery: { candidateCount: 3 },
  });
});

test('keeps ordered attempts when submission fails', async () => {
  const discover = () => ({
    valid: true,
    candidates: [
      { ...candidate, identityStatus: 'unresolved' },
      candidate,
      candidate,
      candidate,
    ],
  });
  const attempts = [
    'unresolved-candidate-identity',
    'context-unavailable',
    'design-refused',
  ].map(attempt);
  for (const submitExperimentDesign of [throwing, async () => refusal]) {
    const readContextSnapshot = jest
      .fn()
      .mockResolvedValueOnce({ valid: false, errors: [] })
      .mockResolvedValue(page);
    const proposeDesign = jest
      .fn()
      .mockReturnValueOnce({ valid: false, errors: [{}] })
      .mockReturnValue({ valid: true, design });
    expect(
      await run({
        discover,
        readContextSnapshot,
        proposeDesign,
        submitExperimentDesign,
      })
    ).toEqual(
      failed(
        submitExperimentDesign === throwing
          ? 'design-submission-failed'
          : 'refused',
        attempts
      )
    );
  }
  expect(
    await run({ proposeDesign: () => ({ valid: false, errors: [] }) })
  ).toEqual(exhausted('design-refused'));
  expect(await run({ proposeDesign: () => refusal })).toEqual(
    exhausted('refused')
  );
});

test.each([
  [throwing, 'context-read-failed'],
  [async () => refusal, 'refused'],
  [
    async () => ({ ...page, continuationCursor: cursor }),
    'context-exceeds-journey-bound',
  ],
  [async () => ({ ...page, totalItems: 2 }), 'context-snapshot-incomplete'],
])('refuses incomplete first reads %p', async (readContextSnapshot, code) => {
  expect(await run({ readContextSnapshot })).toEqual(exhausted(code));
});

test.each([
  [throwing, 'context-read-failed'],
  [async () => refusal, 'refused'],
  [
    async () => ({ ...page, continuationCursor: cursor }),
    'context-snapshot-incomplete',
  ],
  [
    async () => ({ ...page, snapshotId: 'other' }),
    'context-snapshot-incomplete',
  ],
  [
    async () => ({ ...page, mechanism: { id: 'other' } }),
    'context-snapshot-incomplete',
  ],
])('refuses inconsistent later pages %p', async (next, code) => {
  const readContextSnapshot = jest
    .fn()
    .mockResolvedValueOnce({ ...page, nextCursor: cursor, totalItems: 2 })
    .mockImplementationOnce(next);
  expect(await run({ readContextSnapshot })).toEqual(exhausted(code));
});

test('accepts ten pages and stops before requesting an eleventh', async () => {
  for (const size of [10, 11]) {
    let count = 0;
    const readContextSnapshot = async () => ({
      ...page,
      totalItems: size,
      nextCursor: ++count < size ? cursor : null,
    });
    const result = await run({ readContextSnapshot });
    expect(count).toBe(10);
    if (size === 10) expect(result.valid).toBe(true);
    else expect(result).toEqual(exhausted('context-page-limit-exceeded'));
  }
});

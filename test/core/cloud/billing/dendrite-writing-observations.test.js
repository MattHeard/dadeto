import { summarizeWritingObservations } from '../../../../src/core/cloud/dendrite-shadow-prices/writing-observations.js';

const day = '2026-12-04';
const cutoff = '2026-12-06T07:28:52.000Z';
const cohort = '00000000-0000-0000-0000-000000000001';

/**
 * @param {number} attempt Attempt suffix.
 * @param {string} stage Writing stage.
 * @param {object} fields Observation overrides.
 * @param {string} timestamp Log time.
 * @returns {object} Projected writing log.
 */
function row(attempt, stage, fields = {}, timestamp = `${day}T08:00:00Z`) {
  return {
    timestamp,
    jsonPayload: {
      event: 'dendrite.intent.observation',
      schemaVersion: 1,
      intentId: 'start-story',
      stage,
      correlationId: cohort,
      attemptId: `00000000-0000-0000-0000-${String(attempt).padStart(12, '0')}`,
      elapsedMs: 1,
      writeCompleted: true,
      completed: true,
      ...fields,
    },
  };
}

test('counts distinct delayed attempts and avoids charging duplicate logs', () => {
  const submitted = row(2, 'enqueue');
  const summary = summarizeWritingObservations(
    [
      submitted,
      submitted,
      row(3, 'process', {
        attemptedWrites: 3,
        confirmedWrites: 1,
        completed: false,
      }),
      row(
        4,
        'process',
        { attemptedWrites: 4, confirmedWrites: 4 },
        '2026-12-05T00:01:00Z'
      ),
      row(5, 'process'),
      row(6, 'render-variant', {
        attemptedWrites: 2,
        confirmedWrites: 1,
        objectsWritten: 1,
        htmlBytesWritten: 10,
      }),
      row(7, 'render-variant', { objectsWritten: 1, htmlBytesWritten: 20 }),
      row(8, 'render-variant'),
      row(9, 'render-contents', {
        pointLookups: 1,
        queries: 2,
        documentsReturned: 3,
        objectsWritten: 4,
        htmlBytesWritten: 5,
        invalidationsAttempted: 2,
        invalidationsAccepted: 1,
      }),
      row(10, 'render-contents'),
      row(11, 'enqueue', {}, '2026-12-05T00:02:00Z'),
      row(12, 'process', {
        correlationId: '00000000-0000-0000-0000-000000000099',
      }),
      row(13, 'process', {}, cutoff),
      row(14, 'process', {}, '2026-12-03T23:59:59Z'),
    ],
    day,
    cutoff,
    'start-story'
  );

  expect(summary).toMatchObject({
    submissions: 1,
    stages: { enqueue: { attempts: 1 }, process: { attempts: 3, returned: 2 } },
    attemptedProcessorWrites: 7,
    confirmedProcessorWrites: 5,
    processorAttemptsWithoutWriteCounts: 1,
    variantOutputs: {
      attemptedWrites: 2,
      confirmedWrites: 1,
      objectsWritten: 2,
      htmlBytesWritten: 30,
      attemptsWithoutCounts: 2,
    },
    indexReads: { pointLookups: 1, queries: 2, documentsReturned: 3 },
    indexOutputs: {
      objectsWritten: 4,
      htmlBytesWritten: 5,
      invalidationsAttempted: 2,
      invalidationsAccepted: 1,
    },
    indexAttemptsWithoutReadCounts: 1,
    indexAttemptsWithoutOutputCounts: 1,
  });
  expect(JSON.stringify(summary)).not.toContain(cohort);
});

test('excludes story-index counters from the page-writing cohort', () => {
  const result = summarizeWritingObservations(
    [
      row(2, 'enqueue', {
        intentId: 'write-story-page',
        writeCompleted: false,
      }),
    ],
    day,
    cutoff,
    'write-story-page'
  );
  expect(result).not.toHaveProperty('indexOutputs');
  expect(result).toHaveProperty('withoutReturnedStage.enqueue', 1);
});

test.each([
  ['enqueue', { event: 'other' }],
  ['enqueue', { schemaVersion: 2 }],
  ['enqueue', { intentId: 'other' }],
  ['other', {}],
  ['enqueue', { correlationId: null }],
  ['enqueue', { attemptId: 'invalid' }],
  ['enqueue', { writeCompleted: null }],
  ['enqueue', { elapsedMs: '1' }],
  ['enqueue', { elapsedMs: 0.5 }],
  ['enqueue', { elapsedMs: -1 }],
  ['process', { pointLookups: 1 }],
  ['render-contents', { pointLookups: 1 }],
  ['process', { objectsWritten: 1 }],
  ['render-contents', { objectsWritten: 1 }],
  [
    'render-contents',
    {
      objectsWritten: 1,
      htmlBytesWritten: 1,
      invalidationsAttempted: 0,
      invalidationsAccepted: 1,
    },
  ],
  ['render-variant', { objectsWritten: 1 }],
  ['render-variant', { invalidationsAttempted: 1 }],
  ['enqueue', { attemptedWrites: 1, confirmedWrites: 1 }],
  ['process', { confirmedWrites: 1 }],
  ['process', { attemptedWrites: 1 }],
  ['process', { attemptedWrites: 1, confirmedWrites: 2 }],
])('rejects invalid reported writing counters %#', (stage, fields) => {
  expect(() =>
    summarizeWritingObservations(
      [row(2, stage, fields)],
      day,
      cutoff,
      'start-story'
    )
  ).toThrow('Invalid story creation observation');
});

test.each([
  [[], cutoff, 'other', 'Expected start-story'],
  [[], 'invalid', 'start-story', 'UTC ISO cutoff'],
  [[], `${day}T23:59:59.000Z`, 'start-story', 'UTC ISO cutoff'],
  [[], '2026-12-06T07:28:52Z', 'start-story', 'UTC ISO cutoff'],
  [{}, cutoff, 'start-story', 'JSON array'],
  [[row(2, 'enqueue', {}, null)], cutoff, 'start-story', 'log timestamp'],
  [[row(2, 'enqueue', {}, 'invalid')], cutoff, 'start-story', 'log timestamp'],
  [
    [row(2, 'enqueue'), row(2, 'enqueue', { elapsedMs: 2 })],
    cutoff,
    'start-story',
    'Conflicting story observations',
  ],
])(
  'rejects malformed or conflicting evidence %#',
  (rows, end, intent, message) => {
    expect(() => summarizeWritingObservations(rows, day, end, intent)).toThrow(
      message
    );
  }
);

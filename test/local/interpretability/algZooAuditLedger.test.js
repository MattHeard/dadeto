import { createHash } from 'node:crypto';
import { describe, expect, it } from '@jest/globals';
import { createAuditLedger } from '../../../src/local/interpretability/create-audit-ledger.js';

const ledgerPath = '/private/algzoo/run.jsonl';

/**
 * @param {Record<string, any>} [overrides] Injected failing file effects.
 * @returns {Record<string, any>} In-memory file effects and ledger.
 */
function createLedgerHarness(overrides = {}) {
  const files = new Map();
  const mkdirCalls = [];
  const ledger = createAuditLedger({
    ledgerPath,
    pathModule: { dirname: value => value.slice(0, value.lastIndexOf('/')) },
    mkdirImpl: async (...args) => mkdirCalls.push(args),
    readFileImpl: async (file, encoding) => {
      if (!files.has(file)) {
        const error = new Error('missing');
        error.code = 'ENOENT';
        throw error;
      }
      expect(encoding).toBe('utf8');
      return files.get(file);
    },
    appendFileImpl: async (file, contents, options) => {
      expect(options).toEqual({ encoding: 'utf8', mode: 0o600 });
      files.set(file, `${files.get(file) ?? ''}${contents}`);
    },
    sha256Impl: value => createHash('sha256').update(value).digest('hex'),
    ...overrides,
  });
  return { files, ledger, mkdirCalls };
}

describe('AlgZoo audit ledger', () => {
  it('writes ordered lifecycle records and verifies their hash chain', async () => {
    const { files, ledger, mkdirCalls } = createLedgerHarness();
    const first = await ledger.append('session-started', {
      arm: 'treatment',
      sessionId: 'session-1',
    });
    const second = await ledger.append('session-finished', {
      cost: { investigatorTokens: 12, toolCalls: 1 },
      findings: ['bounded', 'synthetic'],
      status: 'submitted',
    });

    expect(first).toMatchObject({ sequence: 1, previousHash: '0'.repeat(64) });
    expect(second).toMatchObject({ sequence: 2, previousHash: first.hash });
    expect(await ledger.readAll()).toEqual([first, second]);
    expect(mkdirCalls).toEqual([
      ['/private/algzoo', { recursive: true, mode: 0o700 }],
      ['/private/algzoo', { recursive: true, mode: 0o700 }],
    ]);
    expect(files.get(ledgerPath).split('\n')).toHaveLength(3);
  });

  it('serializes concurrent appends into sequence order', async () => {
    const { ledger } = createLedgerHarness();
    await Promise.all([
      ledger.append('session-started', { sessionId: 'a' }),
      ledger.append('session-started', { sessionId: 'b' }),
    ]);

    expect((await ledger.readAll()).map(record => record.sequence)).toEqual([
      1, 2,
    ]);
  });

  it('recognizes starts without a terminal lifecycle event', async () => {
    const { ledger } = createLedgerHarness();
    const terminalEvents = [
      'session-finished',
      'run-failed',
      'budget-stopped',
      'run-interrupted',
    ];
    for (const [index, eventType] of terminalEvents.entries()) {
      const sessionId = `completed-${index}`;
      await ledger.append('session-started', { sessionId });
      await ledger.append(eventType, { sessionId });
    }
    await ledger.append('session-started', { sessionId: 'interrupted' });

    await expect(ledger.readInterruptedSessions()).resolves.toMatchObject([
      {
        eventType: 'session-started',
        payload: { sessionId: 'interrupted' },
      },
    ]);
  });

  it('rejects tampered history before appending another record', async () => {
    const { files, ledger } = createLedgerHarness();
    await ledger.append('session-started', { sessionId: 'session-1' });
    files.set(
      ledgerPath,
      files.get(ledgerPath).replace('session-1', 'changed')
    );

    await expect(
      ledger.append('session-finished', { status: 'failed' })
    ).rejects.toThrow('Audit ledger hash chain is invalid at record 1.');
  });

  it('rejects held-out fields, unsupported events, and malformed ledger lines', async () => {
    const { files, ledger } = createLedgerHarness();

    await expect(
      ledger.append('session-finished', {
        result: [{ nested: { heldOutAnswer: 'secret' } }],
      })
    ).rejects.toThrow(
      'Audit payload must be a record without held-out fields.'
    );
    await expect(ledger.append('score-created', {})).rejects.toThrow(
      'Audit event type is not supported.'
    );
    files.set(ledgerPath, '{broken json}\n');
    await expect(ledger.readAll()).rejects.toThrow(
      'Audit ledger contains malformed JSON.'
    );
  });

  it('persists blinded pair score outcomes and scoring failures', async () => {
    const { ledger } = createLedgerHarness();
    const scored = await ledger.append('pair-scored', {
      pairId: 'pair-01',
      scores: [
        {
          submissionIndex: 0,
          targetUnit: 4,
          predictionStatus: 'scored',
          predictionMetrics: { normalizedRmse: 0.08 },
        },
      ],
    });
    const failed = await ledger.append('pair-scoring-failed', {
      pairId: 'pair-02',
      failureCode: 'scorer-error',
    });

    expect(await ledger.readAll()).toEqual([scored, failed]);
    await expect(
      ledger.append('pair-scored', { evaluatorInput: 'held-out secret' })
    ).rejects.toThrow(
      'Audit payload must be a record without held-out fields.'
    );
  });

  it('rejects missing dependencies and invalid event payloads', async () => {
    const base = {
      ledgerPath,
      pathModule: { dirname: () => '/private/algzoo' },
      mkdirImpl: async () => {},
      readFileImpl: async () => '',
      appendFileImpl: async () => {},
      sha256Impl: value => createHash('sha256').update(value).digest('hex'),
    };
    for (const key of [
      'ledgerPath',
      'pathModule',
      'mkdirImpl',
      'readFileImpl',
      'appendFileImpl',
      'sha256Impl',
    ]) {
      expect(() => createAuditLedger({ ...base, [key]: undefined })).toThrow(
        TypeError
      );
    }
    expect(() => createAuditLedger({ ...base, ledgerPath: '  ' })).toThrow(
      TypeError
    );

    const { ledger } = createLedgerHarness();
    await expect(ledger.append('session-started', null)).rejects.toThrow(
      'Audit payload must be a record without held-out fields.'
    );
    await expect(
      ledger.append('session-started', { value: undefined })
    ).rejects.toThrow('Audit payload contains a non-JSON value.');
  });

  it('rejects invalid existing JSONL lines and non-missing filesystem errors', async () => {
    const { files, ledger } = createLedgerHarness();
    files.set(ledgerPath, 'null\n');
    await expect(ledger.readAll()).rejects.toThrow(
      'Audit ledger contains malformed JSON.'
    );
    files.set(ledgerPath, '\n');
    await expect(ledger.readAll()).rejects.toThrow(
      'Audit ledger contains an empty record.'
    );

    const readError = new Error('permission denied');
    const failingLedger = createLedgerHarness({
      readFileImpl: async () => {
        throw readError;
      },
    }).ledger;
    await expect(failingLedger.readAll()).rejects.toBe(readError);
  });

  it('reads valid records without a terminal newline', async () => {
    const { files, ledger } = createLedgerHarness();
    const record = await ledger.append('run-failed', { status: 'failed' });
    files.set(ledgerPath, files.get(ledgerPath).trimEnd());

    expect(await ledger.readAll()).toEqual([record]);
  });
});

it('matches the canonical JSONL format including nested arrays and finite scalars', async () => {
  const { files, ledger } = createLedgerHarness();
  const previousHash = '0'.repeat(64);
  const eventType = 'session-started';
  const payload = { a: [null, true, false, 0, 'test', { a: 1, z: 2 }], z: 3 };
  const unsigned = JSON.stringify({
    eventType,
    payload,
    previousHash,
    sequence: 1,
  });
  const hash = createHash('sha256').update(unsigned).digest('hex');
  const expected = { eventType, hash, payload, previousHash, sequence: 1 };
  await ledger.append(eventType, {
    z: 3,
    a: [null, true, false, 0, 'test', { z: 2, a: 1 }],
  });
  expect(files.get(ledgerPath)).toBe(`${JSON.stringify(expected)}\n`);
  expect(await ledger.readAll()).toEqual([expected]);
  expect(Object.isFrozen(ledger)).toBe(true);
});

it.each([
  'GroundTruth',
  'ground-truth',
  'held_out',
  'EVALUATOR-INPUT',
  'heldOut',
  'evaluatorInput',
])('rejects nested restricted key %s', async key => {
  const { ledger } = createLedgerHarness();
  await expect(
    ledger.append('pair-scored', { nested: [{ [key]: null }] })
  ).rejects.toThrow('Audit payload must be a record without held-out fields.');
});

it('rejects invalid payload shapes and continues processing after rejected appends', async () => {
  const { ledger } = createLedgerHarness();
  for (const payload of [[], false, 3, 'text']) {
    await expect(ledger.append('run-failed', payload)).rejects.toThrow(
      'Audit payload must be a record without held-out fields.'
    );
  }
  await expect(ledger.append('run-failed', { bad: Infinity })).rejects.toThrow(
    'Audit payload contains a non-JSON value.'
  );
  expect(
    (
      await ledger.append('run-failed', {
        heldXXout: true,
        groundXXtruth: 1,
        evaluatorXXinput: 2,
      })
    ).sequence
  ).toBe(1);
});

it('checks history shape and diagnostics before appending', async () => {
  const { ledger, files } = createLedgerHarness();
  for (const text of ['[]', '2', '"s"', '{}\nnull']) {
    files.set(ledgerPath, text);
    await expect(ledger.readAll()).rejects.toThrow(
      'Audit ledger contains malformed JSON.'
    );
  }
  files.set(ledgerPath, '{}\n   \n');
  await expect(ledger.readAll()).rejects.toThrow(
    'Audit ledger contains an empty record.'
  );
  files.set(ledgerPath, '{}');
  await expect(ledger.readAll()).rejects.toThrow(
    'Audit event type is not supported.'
  );
});

it('requires sequential records, linked history and string digests before comparison', async () => {
  const { ledger, files } = createLedgerHarness({ sha256Impl: () => 'digest' });
  const first = await ledger.append('session-started', {});
  const second = await ledger.append('run-failed', {});
  for (const changes of [
    { sequence: 1 },
    { previousHash: 'other' },
    { hash: 1 },
    { hash: 'other' },
  ]) {
    files.set(
      ledgerPath,
      [first, { ...second, ...changes }]
        .map(record => JSON.stringify(record))
        .join('\n')
    );
    await expect(ledger.readAll()).rejects.toThrow(
      'Audit ledger hash chain is invalid at record 2.'
    );
  }
});

it('reports missing path dependencies consistently before file access', () => {
  const message =
    'A ledger path and injected file/digest effects are required.';
  expect(() => createAuditLedger(undefined)).toThrow(message);
  expect(() => createLedgerHarness({ ledgerPath: 2 })).toThrow(message);
  expect(() => createLedgerHarness({ pathModule: null })).toThrow(message);
});

it('preserves non-Error read failures', async () => {
  const { ledger } = createLedgerHarness({
    readFileImpl: () => Promise.reject(null),
  });
  await expect(ledger.readAll()).rejects.toBeNull();
});

it('rejects a non-string record hash before invoking the digest', async () => {
  const { ledger, files } = createLedgerHarness({
    sha256Impl: () => {
      throw new Error('unexpected digest call');
    },
  });
  files.set(
    ledgerPath,
    JSON.stringify({
      eventType: 'run-failed',
      payload: {},
      sequence: 1,
      previousHash: '0'.repeat(64),
      hash: 3,
    })
  );
  await expect(ledger.readAll()).rejects.toThrow(
    'Audit ledger hash chain is invalid at record 1.'
  );
});

it('includes extension metadata outside the payload in verification', async () => {
  const { ledger, files } = createLedgerHarness();
  const unsigned = {
    eventType: 'run-failed',
    heldOutCount: 0,
    payload: {},
    previousHash: '0'.repeat(64),
    sequence: 1,
  };
  const hash = createHash('sha256')
    .update(JSON.stringify(unsigned))
    .digest('hex');
  const record = { hash, ...unsigned };
  files.set(ledgerPath, JSON.stringify(record));
  await expect(ledger.readAll()).resolves.toEqual([record]);
});

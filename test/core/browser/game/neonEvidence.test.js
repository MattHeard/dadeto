import { createPrograms } from '../../../../src/logic/core/browser/game/neon-covenant/research.js';
import { expect, test } from '@jest/globals';
import { EVALUATION_CASES } from '../../../../src/logic/core/browser/game/neon-covenant/evaluationContent.js';
import {
  createEvaluations,
  evaluationComplete,
  evaluationOrder,
  evaluationPages,
  evaluationStatus,
} from '../../../../src/logic/core/browser/game/neon-covenant/evaluation.js';
import {
  migrateEvaluations,
  parseEvaluationOrder,
  parseEvaluations,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/evaluation.js';

test.each(Object.keys(EVALUATION_CASES))(
  'preserves %s findings, fixes and evidence after training',
  focus => {
    const settings = {
      size: 'standard',
      hosting: 'local',
      oversight: 'autonomous',
      specialization: 'autonomous',
    };
    const lab = {
      focus,
      programs: { [focus]: { settings } },
      research: { [focus]: 1 },
      evaluations: createEvaluations(),
      evaluated: { [focus]: 0 },
      data: 'scraped',
      teams: { safety: 1 },
      cash: 100,
      risk: 3,
      testingBudget: 6,
    };
    const rows = [];
    for (const id of Object.keys(EVALUATION_CASES[focus])) {
      lab.testingBudget = 6;
      const before = evaluationPages(lab, id);
      const actions = [];
      for (const verb of [
        'probe',
        'probe',
        'investigate',
        'fix',
        'probe',
        'probe',
      ]) {
        const message = evaluationOrder(
          lab,
          parseEvaluationOrder(focus, `test:${verb}:${id}`).value
        );
        actions.push([
          message,
          lab.cash,
          lab.risk,
          lab.testingBudget,
          evaluationStatus(lab, focus, id),
        ]);
        if (lab.testingBudget === 0 && verb === 'probe') lab.testingBudget = 6;
      }
      rows.push({ before, id, actions, after: evaluationPages(lab, id) });
    }
    expect(evaluationComplete(lab, focus)).toBe(true);
    lab.research[focus]++;
    expect(evaluationComplete(lab, focus)).toBe(false);
    const statuses = Object.keys(EVALUATION_CASES[focus]).map(id =>
      evaluationStatus(lab, focus, id)
    );
    expect({ rows, lab, statuses }).toMatchSnapshot();
  }
);

test('upgrades earned sign-offs without inventing evidence for incomplete training', () => {
  const research = { atlas: 6, ghost: 0, lumen: 48 };
  const lab = {
    rulesVersion: 3,
    research,
    programs: createPrograms({ research }),
    data: 'licensed',
    evaluated: { atlas: 6, ghost: 0, lumen: 12 },
  };
  const saved = { lab, slot: 3 };
  const upgraded = migrateEvaluations(saved);
  expect(upgraded).toMatchSnapshot();
  expect(evaluationComplete(upgraded.lab, 'atlas')).toBe(true);
  expect(evaluationComplete(upgraded.lab, 'ghost')).toBe(false);
  expect(evaluationComplete(upgraded.lab, 'lumen')).toBe(false);
  expect(migrateEvaluations(upgraded)).toBe(upgraded);
  expect(lab.rulesVersion).toBe(3);
});

test('rejects unknown case commands before spending', () => {
  for (const command of [
    'bad:probe:rights',
    'test:unknown:rights',
    'test:probe:missing',
    'test:probe:rights:extra',
  ]) {
    expect(parseEvaluationOrder('atlas', command)).toEqual({
      ok: false,
      error: 'Unknown evaluation operation.',
    });
  }
});

test('accepts stale checkpoints but rejects invented dependencies and invalid budgets', () => {
  const evaluations = createEvaluations();
  const input = { evaluations, research: { atlas: 7 }, testingBudget: 6 };
  const reliability = {
    checkpoint: 6,
    status: 'pass',
    inputs: { progress: 6, size: 'standard' },
  };
  const rights = {
    checkpoint: 6,
    status: 'finding',
    inputs: { data: 'licensed', specialization: 'triage' },
  };
  evaluations.atlas.reliability = reliability;
  evaluations.atlas.rights = rights;
  const failure = { ok: false, error: 'evaluation' };
  for (const testingBudget of [0, 6]) {
    expect(parseEvaluations({ ...input, testingBudget })).toEqual({
      ok: true,
      value: { testingBudget, evaluations },
    });
  }
  for (const candidate of [
    null,
    { testingBudget: 0 },
    { ...input, research: null },
    { ...input, evaluations: {} },
    ...[1.5, -1, 7].map(testingBudget => ({ ...input, testingBudget })),
  ])
    expect(parseEvaluations(candidate)).toEqual(failure);
  for (const atlas of [null, {}, { ...evaluations.atlas, extra: null }]) {
    expect(
      parseEvaluations({ ...input, evaluations: { ...evaluations, atlas } })
    ).toEqual(failure);
  }
  for (const entry of [
    undefined,
    { ...reliability, checkpoint: 0 },
    { ...reliability, checkpoint: 8 },
    { ...reliability, checkpoint: NaN },
    { ...reliability, status: 'stale' },
    ...[
      null,
      {},
      { ...reliability.inputs, extra: 1 },
      { progress: 5, size: 'standard' },
      { progress: 6, size: 'missing' },
      { progress: 6, size: ['standard'] },
    ].map(inputs => ({ ...reliability, inputs })),
  ]) {
    evaluations.atlas.reliability = entry;
    expect(parseEvaluations(input)).toEqual(failure);
  }
  evaluations.atlas.reliability = reliability;
  rights.inputs.data = 'unknown';
  expect(parseEvaluations(input)).toEqual(failure);
});

test('does not upgrade malformed or unsigned legacy ledgers', () => {
  const research = { atlas: 1, ghost: 0, lumen: 0 };
  const programs = createPrograms({ research });
  const evaluated = { atlas: 1, ghost: 0, lumen: 0 };
  for (const state of [
    {},
    { lab: { rulesVersion: 3, research, programs } },
    { lab: { rulesVersion: 3, research, evaluated } },
  ])
    expect(migrateEvaluations(state)).toBe(state);
});

test('requires a specialist, checkpoint, funds and testing capacity', () => {
  const research = { atlas: 20, ghost: 0, lumen: 0 };
  const lab = {
    cash: 2,
    testingBudget: 2,
    teams: { safety: 1 },
    risk: 1,
    evaluated: { atlas: 0 },
    focus: 'atlas',
    research,
    programs: createPrograms({ research }),
    data: 'licensed',
    evaluations: createEvaluations(),
  };
  const order = { verb: 'probe', id: 'reliability' };
  for (const changes of [
    { teams: { safety: 0 } },
    { research: { atlas: 0 } },
    { cash: 1 },
    { testingBudget: 1 },
  ]) {
    const candidate = { ...lab, ...changes };
    const before = structuredClone(candidate);
    expect(evaluationOrder(candidate, order)).toMatch(
      /safety specialist|No checkpoint|Need 2k|Need 2 testing capacity/
    );
    expect(candidate).toEqual(before);
  }
  expect(evaluationOrder(lab, { verb: 'fix', id: 'rights' })).toContain(
    'Investigate a current finding'
  );
  expect(evaluationOrder(lab, { verb: 'investigate', id: 'rights' })).toContain(
    'Investigate a current finding'
  );
  expect(evaluationOrder(lab, order)).toContain('pass');
  expect(lab.risk).toBe(0);
  expect(evaluationOrder(lab, order)).toContain('already recorded');
  expect(evaluationPages(lab, 'rights')[3].text).toContain('result: pass');
  expect(evaluationPages(lab, 'oversight')[3].text).toContain('result: pass');
  lab.programs.atlas.settings.specialization = 'autonomous';
  expect(evaluationPages(lab, 'oversight')[3].text).toContain(
    'result: finding'
  );
});

test('checks current rights evidence independently of training progress inputs', () => {
  const evaluations = createEvaluations();
  const input = { evaluations, research: { atlas: 1 }, testingBudget: 6 };
  const entry = {
    checkpoint: 1,
    status: 'investigated',
    inputs: { data: 'scraped', specialization: 'triage' },
  };
  evaluations.atlas.rights = entry;
  expect(parseEvaluations(input).ok).toBe(true);
  entry.status = 'retest';
  expect(parseEvaluations(input).ok).toBe(true);
  const extra = { ...evaluations, extra: {} };
  expect(parseEvaluations({ ...input, evaluations: extra }).ok).toBe(false);
  for (const checkpoint of [0, -1, '1']) {
    evaluations.atlas.rights = { ...entry, checkpoint };
    expect(parseEvaluations(input).ok).toBe(false);
  }
});

test('requires a numerical signoff for every project', () => {
  const research = { atlas: 1, ghost: 0, lumen: 0 };
  const lab = {
    rulesVersion: 3,
    research,
    programs: createPrograms({ research }),
    evaluated: { atlas: 1 },
  };
  const state = { lab };
  expect(migrateEvaluations(state)).toBe(state);
});

test('keeps signoff pending during investigation and rejects a repeat probe', () => {
  const research = { atlas: 1, ghost: 0, lumen: 0 };
  const lab = {
    focus: 'atlas',
    research,
    programs: createPrograms({ research }),
    evaluated: { atlas: 1 },
    evaluations: createEvaluations(),
    cash: 20,
    testingBudget: 6,
    teams: { safety: 1 },
    data: 'scraped',
    risk: 3,
  };
  for (const id of ['reliability', 'rights', 'oversight']) {
    if (id === 'oversight')
      lab.programs.atlas.settings.oversight = 'autonomous';
    lab.testingBudget = 6;
    const probe = parseEvaluationOrder('atlas', `test:probe:${id}`);
    expect(probe.ok).toBe(true);
    expect(evaluationOrder(lab, probe.value)).toContain('finding');
    expect(lab.evaluated.atlas).toBe(0);
    expect(evaluationOrder(lab, { verb: 'investigate', id })).toContain(
      'investigated'
    );
    expect(evaluationOrder(lab, probe.value)).toContain('already recorded');
  }
});

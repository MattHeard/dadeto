import { createPrograms } from '../../../../src/logic/core/browser/game/neon-covenant/research.js';
import { expect, test } from '@jest/globals';
import { EVALUATION_CASES } from '../../../../src/logic/core/browser/game/neon-covenant/evaluationContent.js';
import {
  createEvaluations,
  migrateEvaluations,
  evaluationComplete,
  evaluationOrder,
  evaluationPages,
  evaluationStatus,
} from '../../../../src/core/browser/game/neon-covenant/evaluation.js';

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
        const message = evaluationOrder(lab, 'test:' + verb + ':' + id);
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

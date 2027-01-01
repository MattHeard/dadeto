import { expect, test } from '@jest/globals';
import { LAB_CONTENT } from '../../../../src/logic/core/browser/game/neon-covenant/content.js';
import {
  configureResearch,
  createPrograms,
  migratePrograms,
  researchEffects,
  researchOptions,
  researchPages,
  settleResearch,
} from '../../../../src/core/browser/game/neon-covenant/research.js';

test('preserves training thresholds and reports only newly earned milestones', () => {
  const research = { atlas: 0, ghost: 0, lumen: 0 };
  const lab = { research, programs: createPrograms({ research }) };
  const timeline = [];
  for (const [id, project] of Object.entries(LAB_CONTENT.projects)) {
    for (const value of Object.values(project.milestones)) {
      for (const progress of [value - 1, value]) {
        research[id] = progress;
        const report = [];
        settleResearch(lab, report);
        timeline.push({
          id,
          progress,
          report,
          earned: lab.programs[id].milestones,
        });
      }
    }
  }
  expect(timeline).toMatchSnapshot();
});

test.each(Object.keys(LAB_CONTENT.projects))(
  'preserves choices, prices, sign-offs and reports for %s',
  focus => {
    const research = { atlas: 0, ghost: 0, lumen: 0 };
    const lab = {
      focus,
      research,
      programs: createPrograms({ research }),
      evaluated: { atlas: 1, ghost: 1, lumen: 1 },
      cash: 500,
    };
    expect(researchPages(lab)).toMatchSnapshot();
    const orders = [];
    for (const axis of ['size', 'hosting', 'specialization', 'oversight']) {
      for (const [key, option] of Object.entries(
        researchOptions(focus, axis)
      )) {
        const command = 'configure:' + axis + ':' + key;
        lab.cash = option.cost;
        const message = configureResearch(lab, command);
        orders.push({
          command,
          message,
          cash: lab.cash,
          effects: researchEffects(lab),
        });
      }
    }
    expect({ orders, lab, pages: researchPages(lab) }).toMatchSnapshot();
  }
);

test('rejects unknown, malformed and unaffordable changes without spending', () => {
  const research = { atlas: 6, ghost: 0, lumen: 0 };
  const original = {
    slot: 2,
    lab: { rulesVersion: 2, research, cash: 0, focus: 'atlas' },
  };
  const migrated = migratePrograms(original);
  expect(migrated).toMatchSnapshot();
  const before = structuredClone(migrated);
  for (const command of [
    'configure:unknown:option',
    'configure:size:standard:extra',
    'configure:size:missing',
    'configure:hosting:district',
  ]) {
    expect(configureResearch(migrated.lab, command)).toMatchSnapshot();
  }
  expect(migrated).toEqual(before);
  expect(migratePrograms(migrated)).toBe(migrated);
  expect(migratePrograms({})).toEqual({});
});

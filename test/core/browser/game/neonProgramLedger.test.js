import { expect, test } from '@jest/globals';
import { LAB_CONTENT } from '../../../../src/logic/core/browser/game/neon-covenant/content.js';
import {
  configureResearch,
  createPrograms,
  researchEffects,
  researchOptions,
  researchPages,
  settleResearch,
} from '../../../../src/logic/core/browser/game/neon-covenant/research.js';
import {
  migratePrograms,
  parsePrograms,
  parseConfiguration,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/research.js';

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
        const command = `configure:${axis}:${key}`;
        lab.cash = option.cost;
        const choice = parseConfiguration(focus, command);
        const message = choice.ok
          ? configureResearch(lab, choice.value)
          : choice.error;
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
    const choice = parseConfiguration(migrated.lab.focus, command);
    expect(
      choice.ok ? configureResearch(migrated.lab, choice.value) : choice.error
    ).toMatchSnapshot();
  }
  expect(migrated).toEqual(before);
  expect(migratePrograms(migrated)).toBe(migrated);
  expect(migratePrograms({})).toEqual({});
});

test('reconstructs each program using its own milestones and allowed settings', () => {
  const research = { atlas: 20, ghost: 0, lumen: 48 };
  const programs = createPrograms({ research });
  const result = parsePrograms({ research, programs });
  expect(result).toEqual({ ok: true, value: programs });
  expect(result.value.atlas.settings).not.toBe(programs.atlas.settings);
  expect(result.value.atlas.milestones).not.toBe(programs.atlas.milestones);
});

test('rejects missing projects, forged settings and inconsistent checkpoints', () => {
  const research = { atlas: 20, ghost: 0, lumen: 48 };
  const programs = createPrograms({ research });
  const { settings, milestones } = programs.atlas;
  const failure = { ok: false, error: 'programs' };
  for (const candidate of [
    null,
    {},
    { programs },
    { research, programs: {} },
    { research, programs: { ...programs, extra: {} } },
  ])
    expect(parsePrograms(candidate)).toEqual(failure);
  for (const progress of [NaN, Infinity, -1, '20'])
    expect(
      parsePrograms({ programs, research: { ...research, atlas: progress } })
    ).toEqual(failure);
  for (const atlas of [
    null,
    {},
    { settings, milestones: null },
    { settings, milestones: [] },
    { settings, milestones: [...milestones].reverse() },
    { settings: { ...settings, extra: 'x' }, milestones },
    { settings: { ...settings, hosting: ['local'] }, milestones },
    { settings: { ...settings, oversight: 'forged' }, milestones },
  ]) {
    expect(
      parsePrograms({ research, programs: { ...programs, atlas } })
    ).toEqual(failure);
  }
});

test('rejects negative progress even when no training milestones were earned', () => {
  const research = { atlas: 0, ghost: 0, lumen: 0 };
  const programs = createPrograms({ research });
  research.ghost = -1;
  expect(parsePrograms({ programs, research }).ok).toBe(false);
});

test('lists earned milestones in order and rejects extra saved milestones', () => {
  const research = { atlas: 20, ghost: 0, lumen: 0 };
  const programs = createPrograms({ research });
  const lab = { focus: 'atlas', programs, research };
  expect(researchPages(lab)[1].text).toContain('Earned: prototype, pilot.');
  programs.atlas.milestones.push('release');
  expect(parsePrograms(lab).ok).toBe(false);
});

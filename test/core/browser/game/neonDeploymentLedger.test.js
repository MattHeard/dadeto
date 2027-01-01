import { expect, test } from '@jest/globals';
import { createInfrastructure } from '../../../../src/logic/core/browser/game/neon-covenant/infrastructure.js';
import { createPrograms } from '../../../../src/logic/core/browser/game/neon-covenant/research.js';
import { migrateEvaluations } from '../../../../src/logic/boundary/browser/game/neon-covenant/evaluation.js';
import {
  deploymentForecast,
  deploymentOrder,
  deploymentPages,
  settleDeployments,
} from '../../../../src/logic/core/browser/game/neon-covenant/operations.js';
import {
  migrateDeployments,
  parseDeployments,
  parseDeploymentOrder,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/operations.js';

test.each([0, 12])(
  'preserves service income and wear with %i training compute',
  training => {
    const research = { atlas: 38, ghost: 64, lumen: 48 };
    const initial = {
      infrastructure: createInfrastructure(),
      data: 'licensed',
      contracts: [],
      fulfilled: [],
      teams: { service: 1 },
      rulesVersion: 3,
      compute: 12,
      cooling: 12,
      cash: 900,
      research,
      evaluated: { ...research },
      deployed: Object.keys(research),
      programs: createPrograms({ research }),
    };
    const { lab } = migrateDeployments(migrateEvaluations({ lab: initial }));
    expect(parseDeployments(lab).ok).toBe(true);
    const flow = deploymentForecast(lab, training);
    const pages = deploymentPages(lab, training);
    const report = [];
    settleDeployments(lab, flow, report);
    const orders = lab.deployed.flatMap(id =>
      ['maintain', 'triage'].map(verb =>
        deploymentOrder(
          lab,
          parseDeploymentOrder(`service:${verb}:${id}`).value
        )
      )
    );
    expect({
      flow,
      pages,
      report,
      orders,
      cash: lab.cash,
      services: lab.deployments,
    }).toMatchSnapshot();
  }
);

test('upgrades only intact rules-four releases and never replays their income', () => {
  const research = { atlas: 38, ghost: 0, lumen: 0 };
  const { lab } = migrateEvaluations({
    lab: {
      research,
      evaluated: { ...research },
      programs: createPrograms({ research }),
      data: 'licensed',
      deployed: ['atlas'],
      cash: 12,
      rulesVersion: 3,
    },
  });
  const result = migrateDeployments({ lab });
  expect(result).toEqual({
    lab: {
      ...lab,
      rulesVersion: 5,
      deployments: {
        atlas: { adoption: 100, maintenance: 100, backlog: 0 },
        ghost: { adoption: 0, maintenance: 100, backlog: 0 },
        lumen: { adoption: 0, maintenance: 100, backlog: 0 },
      },
    },
    toast:
      'Operating ledger upgraded. Existing releases retain full adoption; balances and original backup are preserved. New service requires capacity and maintenance.',
  });
  expect(migrateDeployments(result)).toBe(result);
  for (const state of [
    {},
    ...[
      { programs: null },
      { evaluations: null },
      { deployed: null },
      { deployed: ['unknown'] },
      { deployed: ['atlas', 'atlas'] },
    ].map(changes => ({ lab: { ...lab, ...changes } })),
  ])
    expect(migrateDeployments(state)).toBe(state);
});

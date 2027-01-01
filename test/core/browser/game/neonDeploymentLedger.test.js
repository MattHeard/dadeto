import { expect, test } from '@jest/globals';
import { createLab } from '../../../../src/core/browser/game/neon-covenant/management.js';
import { createPrograms } from '../../../../src/logic/core/browser/game/neon-covenant/research.js';
import { migrateEvaluations } from '../../../../src/logic/boundary/browser/game/neon-covenant/evaluation.js';
import {
  deploymentForecast,
  deploymentOrder,
  deploymentPages,
  migrateDeployments,
  settleDeployments,
  validDeployments,
} from '../../../../src/core/browser/game/neon-covenant/operations.js';

test.each([0, 12])(
  'preserves service income and wear with %i training compute',
  training => {
    const research = { atlas: 38, ghost: 64, lumen: 48 };
    const initial = {
      ...createLab(),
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
    expect(validDeployments(lab)).toBe(true);
    const flow = deploymentForecast(lab, training);
    const pages = deploymentPages(lab, training);
    const report = [];
    settleDeployments(lab, flow, report);
    const orders = lab.deployed.flatMap(id =>
      ['maintain', 'triage'].map(verb =>
        deploymentOrder(lab, `service:${verb}:${id}`)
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

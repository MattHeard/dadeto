import { expect, test } from '@jest/globals';
import { createPrograms } from '../../../../src/logic/core/browser/game/neon-covenant/research.js';
import { createInfrastructure } from '../../../../src/logic/core/browser/game/neon-covenant/infrastructure.js';
import {
  createDeployments,
  launchDeployment,
  deploymentForecast,
  settleDeployments,
  deploymentDelivers,
} from '../../../../src/core/browser/game/neon-covenant/operations.js';

test.each([
  [0, 0, 100],
  [20, 5, 100],
  [3, 1, 100],
  [20, 5, 12],
])(
  'shares %i compute and %i service workers at %i maintenance',
  (compute, service, maintenance) => {
    const deployed = ['atlas', 'ghost', 'lumen'];
    const lab = {
      deployed,
      compute,
      cooling: 18,
      teams: { service },
      programs: createPrograms({
        research: { atlas: 38, ghost: 64, lumen: 48 },
      }),
      infrastructure: createInfrastructure(),
      contracts: ['clinic', 'transit', 'helios'],
      fulfilled: ['transit', 'clinic'],
      contractTerms: { clinic: 'community', transit: 'priority' },
      deployments: createDeployments({ deployed }),
    };
    for (const id of deployed) launchDeployment(lab, id);
    lab.deployments.ghost.maintenance = maintenance;
    lab.deployments.atlas.backlog = 5;
    const flow = deploymentForecast(lab);
    const deliveries = deployed.map(id => deploymentDelivers(flow, id));
    const report = [];
    settleDeployments(lab, flow, report);
    expect({
      flow,
      deliveries,
      report,
      deployments: lab.deployments,
    }).toMatchSnapshot();
  }
);

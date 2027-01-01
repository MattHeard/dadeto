import { expect, test } from '@jest/globals';
import { createPrograms } from '../../../../src/logic/core/browser/game/neon-covenant/research.js';
import { createInfrastructure } from '../../../../src/logic/core/browser/game/neon-covenant/infrastructure.js';
import {
  createDeployments,
  deploymentOrder,
  launchDeployment,
  deploymentForecast,
  settleDeployments,
  deploymentDelivers,
} from '../../../../src/logic/core/browser/game/neon-covenant/operations.js';
import {
  parseDeployments,
  parseDeploymentOrder,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/operations.js';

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

test('charges only affordable and necessary work, preserving queue overflow', () => {
  const deployed = ['atlas'];
  const lab = {
    cash: 3,
    deployed,
    deployments: createDeployments({ deployed }),
  };
  const atlas = lab.deployments.atlas;
  atlas.maintenance = 99;
  atlas.backlog = 13;
  expect(parseDeployments(lab).ok).toBe(true);
  const rows = [];
  for (const [cash, command] of [
    [3, 'service:triage:atlas'],
    [4, 'service:triage:atlas'],
    [4, 'service:triage:atlas'],
    [4, 'service:triage:atlas'],
    [5, 'service:maintain:atlas'],
    [6, 'service:maintain:atlas'],
    [6, 'service:maintain:atlas'],
    [10, 'service:maintain:ghost'],
  ]) {
    lab.cash = cash;
    const reply = deploymentOrder(lab, parseDeploymentOrder(command).value);
    rows.push({ reply, cash: lab.cash, service: { ...atlas } });
  }
  expect(rows).toMatchSnapshot();
});

test('rejects forged deployments and active service records for an unreleased project', () => {
  const deployed = ['atlas'];
  const deployments = createDeployments({ deployed });
  const ledger = { deployed, deployments };
  for (const value of [null, ['atlas', 'atlas'], ['invented'], [['atlas']]])
    expect(parseDeployments({ ...ledger, deployed: value }).ok).toBe(false);
  for (const changes of [{ adoption: 1 }, { maintenance: 99 }, { backlog: 1 }])
    expect(
      parseDeployments({
        ...ledger,
        deployments: {
          ...deployments,
          ghost: { ...deployments.ghost, ...changes },
        },
      }).ok
    ).toBe(false);
  for (const [key, limit] of [
    ['adoption', 100],
    ['maintenance', 100],
    ['backlog', 30],
  ]) {
    for (const value of [0, limit, -1, limit + 1, 0.5]) {
      deployments.atlas[key] = value;
      expect(parseDeployments(ledger).ok).toBe(value === 0 || value === limit);
    }
    deployments.atlas[key] = 0;
  }
});

test('rejects malformed or unknown work without accepting trailing arguments', () => {
  for (const command of [
    null,
    'order:maintain:atlas',
    'service:maintain:atlas:extra',
    'service:repair:atlas',
    'service:triage:unknown',
    'service:triage:constructor',
  ])
    expect(parseDeploymentOrder(command)).toEqual({
      ok: false,
      error: 'Unknown service operation.',
    });
});

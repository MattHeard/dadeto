import { createDeployments } from '../../../../src/logic/core/browser/game/neon-covenant/operations.js';
import {
  manageLab,
  endShift,
  forecastShift,
  forecastPages,
  compareOrder,
  comparisonPages,
} from '../../../../src/core/browser/game/neon-covenant/management.js';
import { expect, test } from '@jest/globals';
import { createNeonState } from '../../../../src/core/browser/game/neon-covenant/simulation.js';

import { readableLabPages } from '../../../../src/logic/core/browser/game/neon-covenant/reportPages.js';

test('shift previews, repair comparisons and paginated choices leave the ledger untouched', () => {
  const state = manageLab(createNeonState(), 'contract:clinic');
  const original = structuredClone(state);
  const pages = forecastPages(state);
  const comparison = comparisonPages(state, 'cooling');
  expect({
    forecast: forecastShift(state),
    repair: compareOrder(state, 'cooling'),
    pages,
    comparison,
    dialogue: readableLabPages(
      [
        ...pages,
        ...comparison,
        {
          text: 'Decide whether to repair the cooling system before the next shift or leave the credits available for payroll.',
          choices: [{ text: 'Repair', command: 'cooling' }],
        },
      ],
      2
    ),
  }).toMatchSnapshot();
  expect(state).toEqual(original);
});
test('service constraints take precedence only for constrained deployments', () => {
  const state = createNeonState();
  const lab = state.lab;
  lab.cooling = 8;
  lab.morale = 50;
  expect(forecastShift(state).bottleneck.kind).toBe('demand');
  lab.deployed = ['atlas'];
  lab.deployments = createDeployments(lab);
  expect(forecastShift(state).bottleneck.kind).toBe('inference');
  lab.teams.service = 0;
  expect(forecastShift(state).bottleneck.kind).toBe('support');
  lab.teams.service = 1;
  lab.research.atlas = 38;
  lab.contracts = ['clinic'];
  state.world.day = 12;
  const forecast = forecastShift(state);
  expect(forecast.bottleneck.kind).toBe('checkpoint');
  expect(forecast.deadlines).toEqual([
    {
      id: 'clinic',
      name: 'Night Clinic',
      package: 'Balanced service',
      shiftsRemaining: 0,
      clawback: 14,
      delivery: true,
      missed: false,
    },
  ]);
  lab.fulfilled = ['clinic'];
  expect(forecastShift(state).deadlines).toEqual([]);
});

test('specific forecast advice, warning text and resolution match the settlement', () => {
  const samples = [
    { morale: 49 },
    { cooling: 4 },
    { compute: 4 },
    { teams: { research: 0, safety: 2, service: 2 } },
    { research: { atlas: 38, ghost: 0, lumen: 0 } },
    { deployed: ['atlas'] },
    { cash: 1 },
    { contracts: ['clinic'] },
    {
      contracts: ['clinic'],
      deployed: ['atlas'],
      research: { atlas: 38, ghost: 0, lumen: 0 },
    },
  ];
  const details = samples.map(changes => {
    const state = createNeonState();
    Object.assign(state.lab, { cooling: 8 }, changes);
    state.lab.deployments = createDeployments(state.lab);
    state.world.day = 12;
    const f = forecastShift(state);
    return {
      constraint: f.bottleneck,
      deadlines: f.deadlines,
      details: forecastPages(state).slice(7),
    };
  });
  expect(details).toMatchSnapshot();
  const hot = createNeonState();
  hot.lab.cooling = 1;
  hot.lab.policy = 'sprint';
  const warned = endShift(hot);
  expect(forecastPages(warned)).toMatchSnapshot();
  expect(comparisonPages(warned, 'hire:ada')).toMatchSnapshot();
});

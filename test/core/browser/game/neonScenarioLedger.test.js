import { expect, test } from '@jest/globals';
import { createIncidentChains } from '../../../../src/core/browser/game/neon-covenant/incidents.js';
import {
  SCENARIOS,
  startScenario,
  settleScenario,
  validScenario,
} from '../../../../src/core/browser/game/neon-covenant/scenarios.js';

test.each(Object.keys(SCENARIOS))(
  'preserves %s setup and deadline outcome',
  id => {
    const lab = startScenario(
      {
        research: { atlas: 0, ghost: 0, lumen: 0 },
        report: ['Opening shift'],
        incidentChains: createIncidentChains(),
        incidents: 0,
      },
      id
    );
    expect(validScenario(lab)).toBe(true);
    expect(lab).toMatchSnapshot();
    const first = settleScenario(lab);
    expect(first.scenario.status).toBe('active');
    lab.scenario.settled = SCENARIOS[id].deadline - 1;
    const last = settleScenario(lab);
    expect(last.scenario.status).toBe('failed');
    expect(validScenario(last)).toBe(true);
    expect(settleScenario(last)).toBe(last);
    expect(last.report).toMatchSnapshot();
  }
);

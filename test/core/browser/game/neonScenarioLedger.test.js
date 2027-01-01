import { parseScenario } from '../../../../src/logic/boundary/browser/game/neon-covenant/scenarios.js';
import { expect, test } from '@jest/globals';
import { createIncidentChains } from '../../../../src/logic/core/browser/game/neon-covenant/incidents.js';
import {
  SCENARIOS,
  startScenario,
  settleScenario,
} from '../../../../src/logic/core/browser/game/neon-covenant/scenarios.js';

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
    expect(parseScenario(lab).ok).toBe(true);
    expect(lab).toMatchSnapshot();
    const first = settleScenario(lab);
    expect(first.scenario.status).toBe('active');
    lab.scenario.settled = SCENARIOS[id].deadline - 1;
    const last = settleScenario(lab);
    expect(last.scenario.status).toBe('failed');
    expect(parseScenario(last).ok).toBe(true);
    expect(settleScenario(last)).toBe(last);
    expect(last.report).toMatchSnapshot();
  }
);

test('accepts standard campaigns and parses only authored scenario progress', () => {
  expect(parseScenario({})).toStrictEqual({ ok: true, value: undefined });
  const progress = {
    id: 'clinicLaunch',
    status: 'success',
    settled: 8,
    startedAt: 1,
    objective: SCENARIOS.clinicLaunch.objective,
  };
  expect(parseScenario({ scenario: progress })).toEqual({
    ok: true,
    value: progress,
  });
  for (const raw of [
    null,
    1,
    { scenario: null },
    ...[
      { id: ['clinicLaunch'] },
      { id: 'missing' },
      { status: 'missing' },
      { settled: 9 },
      { settled: -1 },
      { settled: 0.5 },
      { startedAt: 0 },
      { objective: 'forged' },
    ].map(fields => ({ scenario: { ...progress, ...fields } })),
  ]) {
    expect(parseScenario(raw)).toEqual({ ok: false, error: 'scenario' });
  }
});

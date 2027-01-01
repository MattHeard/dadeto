import {
  parseIncidentChains,
  parseIncidentOrder,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/incidents.js';
import { expect, test } from '@jest/globals';
import { LAB_CONTENT } from '../../../../src/logic/core/browser/game/neon-covenant/content.js';
import {
  createIncidentChains,
  incidentThoughts,
  intervene,
  settleIncidents,
} from '../../../../src/logic/core/browser/game/neon-covenant/incidents.js';

test.each([0, 2])(
  'settles overlapping incidents with %i protected shifts',
  incidentGrace => {
    const lab = {
      incidentChains: createIncidentChains(),
      incidentGrace,
      lastIncidentCost: 0,
      incidents: 0,
      trust: 9,
      cooling: 1,
      morale: 98,
      cash: 100,
      teams: { safety: 0 },
      deployed: [],
      research: { atlas: 1 },
      data: 'scraped',
    };
    const owners = Object.values(LAB_CONTENT.incidents).map(item => item.owner);
    const rows = [];
    for (const day of [1, 1, 2, 3, 4, 5, 6, 7, 8]) {
      const active = day < 5 || day === 6;
      const flow = {
        progress: Number(active),
        demand: 9,
        supportDemand: Number(active),
        supportCapacity: 0,
      };
      const report = [];
      const cost = settleIncidents(lab, flow, day, report);
      const thoughts = owners.flatMap(owner => incidentThoughts(lab, owner));
      const orders =
        day === 4
          ? Object.keys(lab.incidentChains).map(id => intervene(lab, id))
          : [];
      expect(parseIncidentChains(lab).ok).toBe(true);
      rows.push({
        day,
        report,
        thoughts,
        cost,
        orders,
        lab: structuredClone(lab),
      });
    }
    expect(rows).toMatchSnapshot();
  }
);

test('rebuilds independent histories and rejects inconsistent charges', () => {
  const incidentChains = createIncidentChains();
  const lab = { incidentChains, incidentGrace: 0, lastIncidentCost: 0 };
  const failure = { ok: false, error: 'incident' };
  for (const candidate of [
    null,
    {},
    { ...lab, incidentChains: { ...incidentChains, fake: {} } },
    ...[-1, 0.5, 3].map(incidentGrace => ({ ...lab, incidentGrace })),
    ...[-1, Infinity].map(lastIncidentCost => ({ ...lab, lastIncidentCost })),
  ]) {
    expect(parseIncidentChains(candidate)).toEqual(failure);
  }
  for (const fields of [
    { stage: 'invented' },
    { charged: 1 },
    { charged: true, episodes: 1 },
    { stage: 'incident' },
    { stage: 'incident', charged: true },
    { warnedAt: -1 },
    { warnedAt: 1.5 },
    { episodes: -1 },
    { episodes: 0.5 },
  ]) {
    const heat = { ...incidentChains.heat, ...fields };
    expect(
      parseIncidentChains({
        ...lab,
        incidentChains: { ...incidentChains, heat },
      })
    ).toEqual(failure);
  }
  incidentChains.heat = null;
  expect(parseIncidentChains(lab)).toEqual(failure);
  incidentChains.heat = {
    stage: 'incident',
    warnedAt: 1,
    charged: true,
    episodes: 1,
  };
  const result = parseIncidentChains(lab);
  expect(result).toEqual({ ok: true, value: lab });
  expect(result.value.incidentChains.heat).not.toBe(incidentChains.heat);
});

test('only accepts authored response identifiers', () => {
  for (const value of Object.keys(LAB_CONTENT.incidents))
    expect(parseIncidentOrder(value)).toEqual({ ok: true, value });
  for (const value of [undefined, '', 'toString', 'other'])
    expect(parseIncidentOrder(value)).toEqual({
      ok: false,
      error: 'Unknown incident response.',
    });
});

test('limits paid responses to pending episodes and affordable orders', () => {
  const incidentChains = createIncidentChains();
  const lab = {
    incidentChains,
    teams: { safety: 0 },
    cash: 0,
    morale: 42,
    cooling: 1,
    data: 'scraped',
  };
  for (const stage of ['clear', 'recovery', 'intervention']) {
    incidentChains.heat.stage = stage;
    expect(intervene(lab, 'heat')).toBe(
      'No pending response. Inspect the incident register.'
    );
  }
  incidentChains.evaluation.stage = 'warning';
  expect(intervene(lab, 'evaluation')).toBe(
    'Assign an evaluator before checkpoint review.'
  );
  lab.teams.safety = 1;
  expect(intervene(lab, 'evaluation')).toBe(
    'Sable: complete representative probes at the evaluation console. Incident triage cannot grant release evidence.'
  );
  for (const id of ['heat', 'rights', 'support']) {
    incidentChains[id].stage = 'warning';
    const cost = LAB_CONTENT.incidents[id].responseCost;
    lab.cash = cost - 1;
    expect(intervene(lab, id)).toBe(
      `Need ${cost}k credits. Response rejected.`
    );
    lab.cash = cost;
    intervene(lab, id);
    expect(lab.data).toBe(id === 'heat' ? 'scraped' : 'licensed');
    expect(lab.morale).toBe(id === 'support' ? 48 : 42);
    expect(lab.cash).toBe(0);
    expect(incidentChains[id].stage).toBe('intervention');
  }
  expect(lab).toMatchObject({ cooling: 5, morale: 48, data: 'licensed' });
});

test('distinguishes operating limits from overload and checks deployed projects', () => {
  const lab = {
    incidentChains: createIncidentChains(),
    incidentGrace: 0,
    incidents: 0,
    trust: 100,
    cooling: 1,
    teams: { safety: 1 },
    deployed: [],
    research: { atlas: 0, ghost: 0 },
    data: 'scraped',
  };
  const flow = { progress: 1, demand: 1, supportDemand: 1, supportCapacity: 1 };
  settleIncidents(lab, flow, 1, []);
  expect(lab.incidentChains).toEqual(createIncidentChains());
  lab.research.ghost = 1;
  lab.deployed = ['ghost'];
  lab.evaluations = {
    ghost: { reliability: null, rights: null, oversight: null },
  };
  settleIncidents(lab, flow, 2, []);
  expect(lab.incidentChains.evaluation.stage).toBe('warning');
  expect(lab.incidentChains.rights.stage).toBe('warning');
  expect(settleIncidents(lab, flow, 3, [])).toBeGreaterThan(0);
  expect(lab.trust).toBe(
    100 -
      LAB_CONTENT.incidents.evaluation.trustLoss -
      LAB_CONTENT.incidents.rights.trustLoss
  );
});

test('permits two grace shifts and requires literal charge flags', () => {
  const incidentChains = createIncidentChains();
  const lab = { incidentChains, incidentGrace: 2, lastIncidentCost: 0 };
  expect(parseIncidentChains(lab).ok).toBe(true);
  incidentChains.heat.charged = 0;
  expect(parseIncidentChains(lab).ok).toBe(false);
});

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

import { expect, test } from '@jest/globals';
import { LAB_CONTENT } from '../../../../src/logic/core/browser/game/neon-covenant/content.js';
import {
  createIncidentChains,
  incidentThoughts,
  intervene,
  settleIncidents,
  validIncidentChains,
} from '../../../../src/core/browser/game/neon-covenant/incidents.js';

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
      expect(validIncidentChains(lab)).toBe(true);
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

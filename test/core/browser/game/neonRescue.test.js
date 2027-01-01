import { expect, test } from '@jest/globals';
import {
  advanceDistress,
  createDistress,
  rescueConsequence,
  rescueOrder,
  migrateDistress,
} from '../../../../src/core/browser/game/neon-covenant/distress.js';

test.each(['heliosBridge', 'clinicCovenant'])(
  'records the terms, balances and standing changes for %s',
  id => {
    for (const score of [1, 55, 99]) {
      const lab = {
        cash: -11,
        debt: 14,
        distress: createDistress(),
        rescueFinancing: null,
        stakeholderStanding: { clinic: score, investor: score },
      };
      expect(rescueConsequence(lab)).toBe('');
      expect(rescueOrder(lab, id, 3)).toMatchSnapshot();
      advanceDistress(lab, 4, []);
      expect(rescueOrder(lab, 'unknown', 4)).toMatchSnapshot();
      const message = rescueOrder(lab, id, 4);
      const repeated = rescueOrder(lab, id, 4);
      expect({
        message,
        repeated,
        lab,
        consequence: rescueConsequence(lab),
      }).toMatchSnapshot();
    }
  }
);

test('records each step from negative cash through stabilization, relapse and expiry', () => {
  const lab = { cash: 0, distress: createDistress() };
  const timeline = [0, -1, 0, -1, -1, -1, -1].map((cash, index) => {
    lab.cash = cash;
    const report = [];
    const expired = advanceDistress(lab, index + 2, report);
    return { expired, report, distress: { ...lab.distress } };
  });
  expect(timeline).toMatchSnapshot();
});

test.each([8, 9])(
  'upgrades rules %i without inventing prior financing',
  rulesVersion => {
    const state = {
      slot: 2,
      world: { day: 7 },
      lab: { rulesVersion, cash: 38, debt: 17 },
    };
    const upgraded = migrateDistress(state);
    expect(upgraded).toMatchSnapshot();
    expect(state.lab).toEqual({ rulesVersion, cash: 38, debt: 17 });
    expect(migrateDistress(upgraded)).toBe(upgraded);
  }
);

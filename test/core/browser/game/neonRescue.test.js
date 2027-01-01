import {
  migrateDistress,
  parseDistress,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/distress.js';
import { expect, test } from '@jest/globals';
import {
  advanceDistress,
  createDistress,
  rescueConsequence,
  rescueOrder,
} from '../../../../src/logic/core/browser/game/neon-covenant/distress.js';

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

test('parses the exact window and signed note for every legal status', () => {
  for (const distress of [
    createDistress(),
    { status: 'open', openedShift: 1, shiftsRemaining: 2 },
    { status: 'open', openedShift: 4, shiftsRemaining: 1 },
    { status: 'expired', openedShift: 1, shiftsRemaining: 0 },
    { status: 'stabilized', openedShift: 4, shiftsRemaining: 0 },
  ])
    for (const rescueFinancing of [
      null,
      { id: 'heliosBridge', signedShift: 1 },
      { id: 'clinicCovenant', signedShift: 4 },
    ]) {
      const value = { distress, rescueFinancing };
      expect(parseDistress({ ...value, cash: 0 }, 4)).toEqual({
        ok: true,
        value,
      });
    }
});

test('rejects forged notes, future signatures and extra terms', () => {
  const note = { id: 'heliosBridge', signedShift: 1 };
  for (const rescueFinancing of [
    undefined,
    { ...note, id: 'unknown' },
    { ...note, id: ['heliosBridge'] },
    { ...note, advance: 100 },
    ...[0, 1.5, 5, '1'].map(signedShift => ({ ...note, signedShift })),
  ]) {
    expect(
      parseDistress({ distress: createDistress(), rescueFinancing }, 4)
    ).toEqual({ ok: false, error: 'distress' });
  }
});

test('rejects inconsistent status, dates and remaining shifts', () => {
  const open = { status: 'open', openedShift: 1, shiftsRemaining: 2 };
  for (const distress of [
    null,
    { ...open, extra: 0 },
    { ...open, status: 'other', shiftsRemaining: 0 },
    { ...createDistress(), openedShift: 1 },
    { ...createDistress(), shiftsRemaining: 1 },
    { ...open, status: 'expired' },
    { ...open, status: 'stabilized' },
    ...[0, 5, 1.2].map(openedShift => ({ ...open, openedShift })),
    ...[0, 3, 1.5].map(shiftsRemaining => ({ ...open, shiftsRemaining })),
  ]) {
    expect(parseDistress({ distress, rescueFinancing: null }, 4)).toEqual({
      ok: false,
      error: 'distress',
    });
  }
  expect(parseDistress(null, 4)).toEqual({ ok: false, error: 'distress' });
  expect(migrateDistress({})).toEqual({});
});

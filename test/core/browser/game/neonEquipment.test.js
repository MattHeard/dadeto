import { parseInfrastructure } from '../../../../src/logic/boundary/browser/game/neon-covenant/infrastructure.js';
import { expect, test } from '@jest/globals';
import {
  INFRASTRUCTURE,
  createInfrastructure,
  migrateInfrastructure,
  infrastructureEffects,
  infrastructureOrder,
} from '../../../../src/logic/core/browser/game/neon-covenant/infrastructure.js';

test('preserves equipment prices, effects and starting counts', () => {
  expect({ INFRASTRUCTURE, stock: createInfrastructure() }).toMatchSnapshot();
});

test.each(Object.keys(INFRASTRUCTURE))(
  'orders %s up to its limit at the exact price',
  id => {
    const { cost, limit } = INFRASTRUCTURE[id];
    const lab = {
      cash: cost - 1,
      compute: 7,
      cooling: 3,
      infrastructure: createInfrastructure(),
    };
    expect(infrastructureOrder(lab, id)).toMatchSnapshot();
    expect(lab.cash).toBe(cost - 1);
    for (let i = 0; i < limit; i++) {
      lab.cash = cost;
      expect(infrastructureOrder(lab, id)).toMatchSnapshot();
      expect(lab.cash).toBe(0);
    }
    expect(infrastructureOrder(lab, id)).toMatchSnapshot();
    expect({
      lab,
      effects: infrastructureEffects(lab.infrastructure),
    }).toMatchSnapshot();
  }
);

test('rejects unknown equipment without changing the ledger', () => {
  const lab = {
    cash: 100,
    compute: 0,
    cooling: 0,
    infrastructure: createInfrastructure(),
  };
  expect(infrastructureOrder(lab, 'unknown')).toBe(
    'Unknown infrastructure. Order rejected.'
  );
  expect(lab).toEqual({
    cash: 100,
    compute: 0,
    cooling: 0,
    infrastructure: createInfrastructure(),
  });
});

test('reads exact equipment counts including zero and the installation limit', () => {
  const raw = { ...createInfrastructure(), refurbished: 2 };
  const parsed = parseInfrastructure(raw);
  expect(parsed).toEqual({ ok: true, value: raw });
  expect(parsed.value).not.toBe(raw);
});

test('rejects malformed, incomplete or out-of-range inventories', () => {
  const { refurbished, ...rest } = createInfrastructure();
  for (const raw of [
    null,
    undefined,
    'stock',
    {},
    rest,
    { ...rest, unknown: refurbished },
    { ...rest, constructor: 0 },
    ...[-1, 0.5, '1', 3].map(count => ({ ...rest, refurbished: count })),
  ]) {
    expect(parseInfrastructure(raw)).toEqual({ ok: false, error: 'equipment' });
  }
});

test('only rules six receives a new empty inventory and notice', () => {
  const state = { slot: 2, lab: { cash: 75, rulesVersion: 6 } };
  const upgraded = migrateInfrastructure(state);
  expect(upgraded).toEqual({
    slot: 2,
    lab: { cash: 75, rulesVersion: 7, infrastructure: createInfrastructure() },
    toast:
      'Infrastructure options unlocked. Ledger and original slot backup are preserved.',
  });
  expect(state.lab).toEqual({ cash: 75, rulesVersion: 6 });
  for (const other of [{}, upgraded, { lab: { rulesVersion: 5 } }])
    expect(migrateInfrastructure(other)).toBe(other);
});

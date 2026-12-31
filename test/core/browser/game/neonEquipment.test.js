import { expect, test } from '@jest/globals';
import {
  INFRASTRUCTURE,
  createInfrastructure,
  infrastructureEffects,
  infrastructureOrder,
} from '../../../../src/core/browser/game/neon-covenant/infrastructure.js';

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
    expect({ lab, effects: infrastructureEffects(lab) }).toMatchSnapshot();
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

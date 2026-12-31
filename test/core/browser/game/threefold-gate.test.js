import { expect, test } from '@jest/globals';
import {
  getThreefoldGateOutcome,
  THREEFOLD_GATE_REPAIR_GEOMETRY_IDS,
} from '../../../../src/logic/core/browser/game/threefold/outcome.js';

test('only the two gate structures can force the channel open', () => {
  expect(THREEFOLD_GATE_REPAIR_GEOMETRY_IDS).toEqual([
    'gate-counterweight',
    'relief-gate',
  ]);
  expect(
    getThreefoldGateOutcome({
      episode: {},
      player: { destroyedGeometryIds: ['other'] },
      crisis: { stage: 'surge' },
    })
  ).toEqual({ gateState: 'held', drainageState: 'dry' });
});

test.each([
  ['urgent', {}, 'forced-open', 'at-risk'],
  ['surge', {}, 'forced-open', 'flooded'],
  ['aftermath', {}, 'forced-open', 'flooded'],
  ['surge', { gateRepaired: true }, 'repaired', 'flooded'],
  ['aftermath', { gateRepaired: true }, 'repaired', 'receded'],
  [
    'aftermath',
    { gateRepaired: true, gateRepairedBeforeSurge: true },
    'repaired',
    'dry',
  ],
])(
  'resolves %s with episode flags %p',
  (stage, episode, gateState, drainageState) => {
    for (const id of THREEFOLD_GATE_REPAIR_GEOMETRY_IDS) {
      expect(
        getThreefoldGateOutcome({
          episode,
          player: { destroyedGeometryIds: [id] },
          crisis: { stage },
        })
      ).toEqual({ gateState, drainageState });
    }
  }
);

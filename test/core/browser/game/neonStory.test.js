import { expect, test } from '@jest/globals';
import {
  ART,
  LAB_CONTENT,
} from '../../../../src/logic/core/browser/game/neon-covenant/content.js';
import { campaignEpilogue } from '../../../../src/logic/core/browser/game/neon-covenant/epilogue.js';

test('preserves the lab map, artwork, commercial terms and chapter text', () => {
  expect({ ART, LAB_CONTENT }).toMatchSnapshot();
});

test.each([
  ['insolvent', [], null],
  ['acquired', ['atlas'], null],
  ['city-covenant', ['atlas', 'ghost'], null],
  ['gilded-cage', [], null],
  ['independent', [], null],
  ['independent', ['ghost'], { id: 'heliosBridge' }],
])(
  'preserves closing evidence for %s with %j and %j',
  (outcome, deployed, rescueFinancing) => {
    const settings = {
      specialization: 'care',
      size: 'small',
      hosting: 'local',
      oversight: 'human',
    };
    const lab = {
      deployed,
      rescueFinancing,
      programs: { atlas: { settings }, ghost: { settings } },
      employees: [
        { name: 'Ada', role: 'research' },
        { name: 'Ion', role: 'compute' },
      ],
      stakeholderStanding: {
        workforce: 45,
        clinic: 80,
        transit: 80,
        regulator: 30,
        investor: 10,
      },
      morale: 72,
      incidents: 3,
      debt: 42,
    };
    expect(campaignEpilogue(outcome, lab)).toMatchSnapshot();
  }
);

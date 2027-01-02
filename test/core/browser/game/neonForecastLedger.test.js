import { expect, test } from '@jest/globals';
import { createNeonState } from '../../../../src/core/browser/game/neon-covenant/simulation.js';
import { manageLab } from '../../../../src/core/browser/game/neon-covenant/management.js';
import { readableLabPages } from '../../../../src/logic/core/browser/game/neon-covenant/reportPages.js';
import {
  forecastShift,
  forecastPages,
  compareOrder,
  comparisonPages,
} from '../../../../src/core/browser/game/neon-covenant/forecast.js';

test('shift previews, repair comparisons and paginated choices leave the ledger untouched', () => {
  const state = manageLab(createNeonState(), 'contract:clinic');
  const original = structuredClone(state);
  const pages = forecastPages(state);
  const comparison = comparisonPages(state, 'cooling');
  expect({
    forecast: forecastShift(state),
    repair: compareOrder(state, 'cooling'),
    pages,
    comparison,
    dialogue: readableLabPages(
      [
        ...pages,
        ...comparison,
        {
          text: 'Decide whether to repair the cooling system before the next shift or leave the credits available for payroll.',
          choices: [{ text: 'Repair', command: 'cooling' }],
        },
      ],
      2
    ),
  }).toMatchSnapshot();
  expect(state).toEqual(original);
});

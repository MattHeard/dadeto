import { test, expect } from '@jest/globals';
import {
  obstaclePixels,
  crossingPixels,
} from '../../../../src/logic/core/browser/game/mosslight-valley/scenery.js';
import { pixelGrid } from './pixelGrid.js';
const palette = ['dark', 'ground', 'light', 'shine'];
test.each(['lab', 'village', 'orchard', 'shore', 'hollow', 'unknown'])(
  'obstacle %s',
  region => {
    for (const roof of [false, true])
      expect(
        pixelGrid(obstaclePixels({ region, roof, palette }))
      ).toMatchSnapshot();
  }
);
test.each(['up', 'down', 'right', 'left', 'unknown'])(
  'crossing %s',
  direction => {
    expect(
      pixelGrid(
        crossingPixels({ direction, gateway: false, locked: false, palette })
      )
    ).toMatchSnapshot();
  }
);
test.each([true, false])('gateway locked %s', locked => {
  expect(
    pixelGrid(
      crossingPixels({ direction: 'up', gateway: true, locked, palette })
    )
  ).toMatchSnapshot();
});

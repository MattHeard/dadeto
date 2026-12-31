import { test, expect } from '@jest/globals';
import { generateBackgroundTile } from '../../../../src/logic/core/browser/game/mosslight-valley/tileGenerator.js';
const palette = ['shadow', 'ground', 'light', 'glimmer'];
test.each(['lab', 'shore', 'orchard', 'hollow', 'village'])(
  'terrain rectangles for %s',
  region => {
    const samples = Array.from({ length: 17 }, (_, x) =>
      generateBackgroundTile({ x: x - 5, y: 2 }, { region, palette })
        .map(({ x, y, width, height, fill }) =>
          [x, y, width, height, fill].join(',')
        )
        .join(' ')
    );
    expect(samples).toMatchSnapshot();
  }
);
test('blocked tiles preserve the ground under roof and wall pixels', () => {
  for (const roof of [true, false, undefined]) {
    const surface = { region: 'village', palette };
    const [bed, ...obstacle] = generateBackgroundTile({ x: 1, y: 2 }, surface, {
      blocked: true,
      roof,
    });
    expect(bed).toEqual({ x: 0, y: 0, width: 12, height: 12, fill: 'ground' });
    expect(obstacle.map(pixel => pixel.fill)).toContain(
      roof ? '#914b44' : '#70513d'
    );
  }
});

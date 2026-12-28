import {
  createTitleHandle,
  headerBanner,
} from '../../../src/logic/core/build/title.js';

test('creates a title handle exposing the banner renderer', () => {
  expect(createTitleHandle()).toEqual({ headerBanner });
});

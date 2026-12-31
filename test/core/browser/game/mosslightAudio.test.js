import { expect, test } from '@jest/globals';
import { createAudioAdapter } from '../../../../src/logic/boundary/browser/game/mosslight-valley/audio.js';

test('mutes new cues while still allowing an explicit stop', () => {
  const cues = [];
  const player = createAudioAdapter(
    new Map([['playAudioCue', cue => cues.push(cue)]])
  );
  expect(player.isEnabled()).toBe(true);
  player.play('open');
  player.setEnabled(false);
  expect(player.isEnabled()).toBe(false);
  player.play('muted');
  player.stop();
  player.setEnabled(true);
  player.play('close');
  expect(cues).toEqual(['open', 'stop', 'close']);
});
test.each([undefined, null, {}, new Map()])(
  'tolerates missing audio callbacks in %p',
  env => {
    const player = createAudioAdapter(env);
    player.play('open');
    player.stop();
    expect(player.isEnabled()).toBe(true);
  }
);

test('reports a boolean for settings from untyped callers', () => {
  const player = createAudioAdapter();
  player.setEnabled(0);
  expect(player.isEnabled()).toBe(false);
  player.setEnabled(1);
  expect(player.isEnabled()).toBe(true);
});

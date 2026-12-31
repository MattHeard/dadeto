/** @typedef {{play: (name: string) => void, stop: () => void, setEnabled: (value: unknown) => void, isEnabled: () => boolean}} AudioCueAdapter */

/**
 * Create an optional cue player that degrades safely when audio is unavailable.
 * @param {{get?: (key: 'playAudioCue') => ((name: string) => void)|undefined}|null} [env] Audio cue callbacks.
 * @returns {AudioCueAdapter} A controllable audio cue adapter.
 */
export function createAudioAdapter(env) {
  const cue = env?.get?.('playAudioCue');
  let settings = parseAudioSettings(true);
  return {
    play(name) {
      if (settings.enabled) cue?.(name);
    },
    stop() {
      cue?.('stop');
    },
    setEnabled(value) {
      settings = parseAudioSettings(value);
    },
    isEnabled() {
      return settings.enabled;
    },
  };
}

/**
 * @param {unknown} value Audio preference from the caller.
 * @returns {{enabled: boolean}} Normalized playback settings.
 */
function parseAudioSettings(value) {
  return { enabled: Boolean(value) };
}

import { expect, test } from '@jest/globals';
import {
  questJournal,
  questAvailable,
  recordEvent,
  selectEnding,
} from '../../../../src/logic/core/browser/game/mosslight-valley/quests.js';

const quest = { goal: 'awake', requires: ['met', 'key'], title: 'Wake' };
const content = { quests: { wake: quest }, endings: { rest: 'Dawn' } };
const state = { world: { flags: { met: true }, time: 4 }, tick: 7 };

test('a fulfilled goal takes precedence over unmet prerequisites', () => {
  for (const [flags, status] of [
    [{ met: true }, 'rumor'],
    [{ key: 1 }, 'rumor'],
    [{ met: true, key: 1 }, 'active'],
    [{ awake: true }, 'complete'],
  ]) {
    expect(questJournal({ world: { flags } }, content)).toEqual([
      { id: 'wake', ...quest, status },
    ]);
  }
  expect(questAvailable(quest, { met: true, key: 0 })).toBe(false);
  expect(questAvailable(quest, { met: true, key: 'yes' })).toBe(true);
});

test('events keep journal order, deduplicate names and count every fragment', () => {
  const first = recordEvent(state, 'dreamFragment');
  expect(first.world.flags).toEqual({
    met: true,
    dreamFragment: true,
    memoryCount: 1,
  });
  const event = 'gate_is_open';
  const second = recordEvent(first, event, false);
  expect(second.toast).toBe('gate is open');
  const last = recordEvent(second, 'dreamFragment');
  expect(last).toEqual({
    tick: 7,
    world: {
      time: 4,
      flags: {
        met: true,
        [event]: false,
        dreamFragment: true,
        memoryCount: 2,
      },
    },
    journal: ['dreamFragment', 'gate_is_open'],
    toast: 'dreamFragment',
  });
  expect(state.world.flags).toEqual({ met: true });
});

test('only an authored ending closes the conversation', () => {
  const before = { ...state, dialogue: { index: 1 } };
  expect(selectEnding(before, 'missing', content)).toBe(before);
  expect(selectEnding(before, 'rest', content)).toEqual({
    tick: 7,
    world: { time: 4, flags: { met: true, ending: 'rest', valleyAwake: true } },
    ending: { id: 'rest', text: 'Dawn' },
    dialogue: null,
  });
});

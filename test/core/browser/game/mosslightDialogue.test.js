import { expect, test } from '@jest/globals';
import {
  openDialogue,
  advanceDialogue,
  moveDialogueChoice,
  chooseDialogue,
  currentLine,
} from '../../../../src/logic/core/browser/game/mosslight-valley/dialogue.js';

const state = {
  tick: 8,
  world: { time: 2, flags: { heard: true }, relationships: { iris: 3 } },
};
const choices = [
  { label: 'Help', set: { helped: true }, bond: 2 },
  { label: 'Wait' },
];
const lines = [
  { text: 'Hello' },
  { text: 'Ready?', choices },
  { text: 'Goodbye' },
];

test('the current line controls which choices are visible', () => {
  const first = openDialogue(state, 'iris', lines);
  expect(first).toEqual({
    ...state,
    dialogue: { actorId: 'iris', lines, index: 0, choices: [] },
  });
  expect(currentLine(first)).toBe(lines[0]);
  expect(moveDialogueChoice(first, 1)).toBe(first);
  const second = advanceDialogue(first);
  expect(currentLine(second)).toBe(lines[1]);
  expect(second.dialogue).toEqual({
    actorId: 'iris',
    index: 1,
    lines,
    choices,
  });
  const last = advanceDialogue(second);
  expect(last.dialogue.choices).toEqual([]);
  expect(advanceDialogue(last)).toEqual({ ...state, dialogue: null });
  expect(currentLine(openDialogue(state, 'iris', []))).toBeNull();
});

test('moving selection leaves the conversation and story intact', () => {
  const first = openDialogue(state, 'iris', [lines[1]]);
  expect(first.dialogue.choices).toBe(choices);
  for (const direction of [-1, 0, 1]) {
    expect(moveDialogueChoice(first, direction)).toEqual({
      ...first,
      dialogue: { ...first.dialogue, selected: direction > 0 ? 1 : 0 },
    });
  }
  expect(chooseDialogue(first, 2)).toBe(first);
  expect(chooseDialogue(first, 0)).toEqual({
    tick: 8,
    dialogue: null,
    toast: 'Help',
    world: {
      time: 2,
      flags: { heard: true, helped: true },
      relationships: { iris: 5 },
    },
  });
  expect(chooseDialogue(first, 1)).toEqual({
    ...state,
    dialogue: null,
    toast: 'Wait',
  });
  expect(
    chooseDialogue(openDialogue(state, 'new', [lines[1]]), 0).world
      .relationships
  ).toEqual({ iris: 3, new: 2 });
});

test('missing conversations or choices do not change state', () => {
  expect(currentLine(state)).toBeNull();
  expect(advanceDialogue(state)).toBe(state);
  for (const before of [state, { ...state, dialogue: {} }]) {
    expect(moveDialogueChoice(before, 1)).toBe(before);
    expect(chooseDialogue(before, 0)).toBe(before);
  }
});

test('an absent line clears the preceding choices without ending the conversation', () => {
  const first = openDialogue(state, 'iris', [lines[1], undefined, lines[2]]);
  const gap = advanceDialogue(first);
  expect(currentLine(gap)).toBeNull();
  expect(gap.dialogue.choices).toEqual([]);
  expect(currentLine(advanceDialogue(gap))).toBe(lines[2]);
});

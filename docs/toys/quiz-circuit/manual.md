# Quiz Circuit

## What this toy does

[Play Quiz Circuit](/quiz-circuit/) on one shared screen. Keep your pieces and rings on the board. To play on TV, mirror the screen or cast the desktop Chrome tab.

## Input

Roll, move and tap the colour you land on. Choose any colour for a rainbow and roll again for grey.

### Example

Tap Blue, read the geography question aloud and tap your answer.

### Schema

These are the starting buttons. No typing is needed.

```json
{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"string","enum":["Red","Orange","Yellow","Green","Blue","Purple","Final"]}
```

## Output

A tick marks the right answer. Choose Next to continue.

### Example

A correct answer at the blue hub earns the blue ring and another roll.

## Behavior

Under the default rules, roll again after a correct answer. Pass the die after a miss. With all six rings, choose Final. Three correct answers win. Three misses end the attempt. Keep the rings and try again next turn. Each colour has 300 questions, 60 at each of five levels. Some facts appear in both directions. Use Settings → New game to clear players and reshuffle.

Tap Fullscreen to hide browser controls on supported devices. Tap Exit fullscreen to return without losing your turn.

## Playing with a group

Open Settings to set the ring target from one to six. Open Players to add names. Pick a level from 1 to 5 for each person. Each notch filters all six colours and the final to its own question pool. Questions reshuffle after that pool runs out. Without players the game draws from all levels.

Pause screen mirroring first if you want to keep the camera view private. Tap Photo beside a player and allow camera access. Use Switch camera to change sides on supported devices. Centre the face inside the circle and tap Capture. The game crops the circle automatically. Check the bobblehead, then choose Retake or Use photo. You can also choose a picture and adjust the crop with the sliders. Photos disappear on reload.

Tap a player on the board screen to give them the turn. Correct answers keep the turn. At a hub, tap Claim after answering correctly. Players can correct rings in Players. Only distinct rings count. Misses pass play to the next player. Reach the target to unlock Final and get three right to win.

## Answer timer

Open Settings and choose Time per question. Everyone gets 30 seconds by default. Choose 15, 30, 45 or 60 seconds, or Untimed. The countdown starts when a question appears, including each question in the final. Orange means five seconds remain. At zero the game shows the answer and counts one miss. Tap Next when ready.

## Settings and interruptions

Settings lets you change the final to sudden death, best of three or best of five. Turn off extra rolls to rotate after every question. You can mute sounds, hide photos or disable animations. The device reduced-motion preference always wins.

Pause hides the question and freezes the clock. Resume continues with the remaining time. Leaving the tab pauses by default. Local recovery saves names, scores, deck order and the current question in this browser when storage is available. Reloaded open questions start paused. Disable saving in Settings to clear saved progress. Restore defaults resets preferences.

After an answer, use Report to describe a problem. Prepare report creates text to copy or review in a public GitHub issue. You decide whether to submit it. Leave private details out.

## TV display

Screen mirroring works independently of the optional Google Cast setup. A [registered Google Cast receiver](https://developers.google.com/cast/docs/registration) is required for the separate display. The sender loads the Google SDK only when you choose Enable Cast.

In Settings → Google Cast, enter the registered app ID for this game, choose Enable Cast, then Cast to TV. The TV displays player names, scores, the timer, the question photo and choices. Portraits and reports stay on the controller. Pause conceals the question. Use Settings → Google Cast → Disconnect to finish. Reconnect after reloading.

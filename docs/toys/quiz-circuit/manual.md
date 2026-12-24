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

Open [TV mode](https://mattheard.net/quiz-circuit/tv.html) in a browser with WebRTC on the TV or on a laptop connected by HDMI. Select Show QR code. On the same Wi-Fi, scan within three minutes with your phone, select Connect to TV and close Settings. Keep the code private. Pairing uses PeerJS Cloud for signalling and Google STUN for network discovery. It needs internet and a direct connection between devices. Guest Wi-Fi can block this. Scan a fresh code after a reload.

Screen mirroring also works. Only native Cast requires a [registered Google Cast receiver](https://developers.google.com/cast/docs/registration).

In Settings → Google Cast, enter the registered app ID for this game, choose Enable Cast, then Cast to TV. The TV displays player names, scores, the timer, the question photo and choices. Portraits and reports stay on the controller. Pause conceals the question. Use Settings → Google Cast → Disconnect to finish. Reconnect after reloading.

## Undo and rematches

Use Undo before the next question or a change to players or settings. The previous question returns paused with a fresh timer. Undo history clears on reload. Finish a winning game to see each player’s results. Play again keeps the players and resets their scores and statistics.

## Offline play

Open the game online and check the offline status in Settings before disconnecting. Use Install if offered or your browser’s home screen menu. Questions and photos work offline while the browser retains the cached files. TV pairing needs a connection.

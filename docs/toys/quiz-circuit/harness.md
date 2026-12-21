# Harness

Run NODE_OPTIONS=--experimental-vm-modules node_modules/.bin/jest --runInBand test/generator/quizCircuit.test.js. Open src/content/pages/quiz-circuit/index.html in Chrome and mirror the screen to check TV legibility.

At 820 × 394 CSS pixels in landscape, show the 88-key instrument question. Check that the 4:3 photo is at least 220 pixels wide beside the question and both answer rows, with the footer visible. Rotate to portrait and check the photo sits above the choices without horizontal scrolling. Return to the colour picker and confirm all three landscape columns use the available width.

## Cast registration and verification

1. In the [Cast Developer Console](https://cast.google.com/publish/), add a Custom Web Receiver named Quiz Circuit with the URL https://mattheard.net/quiz-circuit/receiver.html. Follow [Google’s registration steps](https://developers.google.com/cast/docs/registration) for the Chromecast test device and restart it once registration propagates.
2. On the same network open https://mattheard.net/quiz-circuit/ in a Cast-enabled browser. In Settings → Google Cast, enter the app ID, enable the SDK, choose Cast to TV and select the test device. No source edit is necessary.
3. Check that the TV mirrors the visible quiz, including the timer. Verify a paused question is concealed and an answer is marked only after selection or expiry. Confirm the camera and reports stay off the TV. Disconnect and reconnect. Record the test device, browser and results before claiming physical support.

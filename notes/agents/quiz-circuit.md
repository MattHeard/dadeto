# Quiz Circuit

A separate Cast receiver requires registration. Keep the question screen self-contained so a browser can mirror it. Verify the actual phone and TV before claiming device support.

## Fullscreen

Android Chrome toolbars crowded out the footer in landscape. Use document fullscreen and follow fullscreenchange for system exits. Check the footer and a long question on a mirrored phone after rotation.

## Player sessions

Random answer order precludes filtering by button position. Ratings follow the unshuffled cards in groups of ten. Keep topic photos and levels aligned when adding cards. Each level draws without replacement across players until exhausted. Check the local photo credit list and test actual camera capture on Android separately from the mocked crop.

## Circular camera guide

A square preview covers the shorter video dimension, so a 10% inset on each edge leaves 80% for the crop. Mirror both preview and output for selfies. The first Jest run checked media state before the mock promise crossed the JSDOM boundary. Waiting for the next event loop turn verified late stream cleanup. Test real camera rotation separately.

## Landscape question photos

The phone rule limited images to 90px wide. Give the image a column spanning the question and answers, and collapse it when the picker hides the image. A static Chromium fixture with the Arts photo at 820 × 394 measured 251px wide with the footer ending at 337px. Include the actual image in sizing checks because missing intrinsic dimensions can change grid measurements.

## Upright player cues

Both the active portrait and the shared reward animation rotated. Pulse the active portrait border and glow, and move rewards vertically. Check an active player, a correct answer and a ring claim with reduced motion both on and off.

## Answer timer

A delayed timer callback could let a late tap earn a ring. Check the same monotonic deadline when an answer is selected and when the countdown updates. The quiz tests simulate a tap at the deadline and repeated expiration callbacks in a final.

## Interrupted games

Generated distractors change on reload. Save the exact four choices and the final counters from before the answer. Replaying a reveal once reconstructs the result without awarding another point. Test a reload before and after the second final answer with an origin-backed JSDOM. Keep portraits out of the save.

## Catalogue and Cast

New topics pair facts in both directions. Preserve the first 60 cards in each colour so earlier saves retain their indexes. The first audit found two duplicate prompts, which were replaced. Check all 1,800 texts, levels, choices and photo indexes. The optional sender observes only visible game controls so a delivery error cannot trigger a retry loop by updating its own status. Register and test the receiver separately.

## Family play (dadeto-41o0)

Cast registration failed, so the browser pairing lobby reuses the public receiver frame. Keep the Cast SDK out of the QR path. The Jest suite simulates two peers and rejects incorrect secrets. A jsQR round trip verified the locally generated code. Test actual Wi-Fi and TV browser support separately.

Repeated clues came from reversed pairs across difficulty levels. Keep a shared recent-facts list and test mixed decks. Historical spot checks included the [Hubble launch](https://science.nasa.gov/mission/hubble/overview/hubble-timeline/hubble-history-timeline-full-text/), [UN declaration](https://www.un.org/en/about-us/universal-declaration-of-human-rights/), [Gagarin flight](https://science.nasa.gov/image-article/apod-2001-april-14-man-enters-space/) and [Civil Rights Act](https://www.archives.gov/milestone-documents/civil-rights-act).

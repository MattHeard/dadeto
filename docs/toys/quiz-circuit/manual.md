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

Roll again after a correct answer. Pass the die after a miss. With all six rings, choose Final. Three correct answers win. Three misses end the attempt. Keep the rings and try again next turn. Each colour has 60 questions before a reshuffle. Refreshing resets the decks.

Tap Fullscreen to hide browser controls on supported devices. Tap Exit fullscreen to return without losing your turn.

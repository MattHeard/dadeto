import { describe, test, expect } from '@jest/globals';
import { styles } from '../../src/build/styles.js';

describe('styles constant', () => {
  test('makes the handheld keypad full-width with side-by-side controls', () => {
    const css = styles();
    expect(css).toMatch(/\.mosslight-keypad-form\s*\{\s*width: 100%;/);
    expect(css).toMatch(
      /\.mosslight-keypad-form > \.mosslight-keypad\s*\{\s*display: grid;/
    );
    expect(css).toContain('grid-template-areas: "dpad face" "system system"');
    expect(css).toContain('grid-area: dpad');
    expect(css).toContain('grid-area: face');
    expect(css).toContain('grid-area: system');
  });
  test('includes TUI-styled form controls', () => {
    const css = styles();
    expect(typeof css).toBe('string');
    expect(css).toContain('input:not([type="file"]):not([type="checkbox"])');
    expect(css).toContain('textarea');
    expect(css).toContain('select');
    expect(css).toContain('background-color: var(--terminal-panel)');
    expect(css).toContain('line-height: var(--cell-h)');
    expect(css).toContain('select.input');
    expect(css).toContain('select.output');
    expect(css).not.toContain('input[type="file"]');
    expect(css).toContain('input[type="checkbox"]');
    expect(css).toContain('accent-color: var(--terminal-accent)');
    expect(css).toContain('.mobile-controls-grid button');
    expect(css).toContain('-webkit-user-select: none');
    expect(css).toContain('user-select: none');
    expect(css).toContain('touch-action: manipulation');
  });

  test('defines character-grid terminal sizing and media containment', () => {
    const css = styles();
    expect(css).toContain('@font-face');
    expect(css).toContain('font-family: "DADETO Sarasa"');
    expect(css).toContain('/fonts/sarasa-gothic/v1.0.40/');
    expect(css).toContain('"DADETO Sarasa", ui-monospace');
    expect(css).toContain('--cell-w: 1ch');
    expect(css).toContain('--cell-h: 24px');
    expect(css).toContain(
      'width: min(100%, calc(var(--cols) * var(--cell-w)))'
    );
    expect(css).toContain('.value:has(> img)');
    expect(css).toContain('p.value:has(> iframe)');
    expect(css).toContain('max-width: min(100%, calc(48 * var(--cell-w)))');
  });

  test('includes focus mode layout rules for toy articles', () => {
    const css = styles();
    expect(css).toContain('#container.toy-focus-mode-host');
    expect(css).toContain('width: 100vw');
    expect(css).toContain('overflow: visible');
    expect(css).toContain('.entry.toy-focus-mode');
    expect(css).toContain('min-height: 100dvh');
    expect(css).toContain('margin-inline: 0');
    expect(css).toContain('.toy-focus-toggle');
  });

  test('centers the terminal surface over the textured page background', () => {
    const css = styles();
    expect(css).toContain('margin-inline: auto');
    expect(css).toContain('background: transparent');
    expect(css).toContain('background-image: linear-gradient');
    expect(css).toContain('round(down, 100%, var(--cell-w))');
    expect(css).toContain('mod(100dvh, var(--cell-h))');
    expect(css).not.toContain('background: var(--terminal-bg)');
  });

  test('mutes key labels until the row is hovered', () => {
    const css = styles();
    expect(css).toContain('--terminal-key-muted: color-mix');
    expect(css).toContain('color: var(--terminal-key-muted)');
    expect(css).toContain('.key:not(.article-title):hover');
    expect(css).toContain('color: var(--terminal-key)');
  });

  test('contains multiple CSS rules', () => {
    const css = styles();
    const ruleCount = (css.match(/\{/g) || []).length;
    expect(ruleCount).toBeGreaterThan(5);
  });

  test('includes rule to hide beta posts', () => {
    const css = styles();
    expect(css).toMatch(/\.release-beta\s*{\s*display: none;\s*}/);
  });
});

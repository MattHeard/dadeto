/**
 * Return the CSS styles used across generated pages.
 * @returns {string} Inline CSS rules.
 */
export function styles() {
  return STYLES;
}

const STYLES = String.raw`
  @font-face {
    font-family: "DADETO Sarasa";
    src: url("/fonts/sarasa-gothic/v1.0.40/sarasa-fixed-sc-regular.woff2") format("woff2");
    font-weight: 400;
    font-style: normal;
    font-display: swap;
  }

  @font-face {
    font-family: "DADETO Sarasa";
    src: url("/fonts/sarasa-gothic/v1.0.40/sarasa-fixed-sc-bold.woff2") format("woff2");
    font-weight: 700;
    font-style: normal;
    font-display: swap;
  }

  :root {
    color-scheme: dark;
    --bg: #121212;
    --terminal-bg: #121212;
    --terminal-fg: #cccccc;
    --terminal-key: #33ccff;
    --terminal-key-muted: color-mix(in srgb, var(--terminal-key) 46%, var(--bg));
    --terminal-heading: #ffffff;
    --terminal-accent: #00ffff;
    --terminal-hover: #33ffff;
    --terminal-panel: #1a1a1a;
    --terminal-warning: #ffa500;
    --terminal-border: #33ccff;
    --terminal-success: #00ff00;
    --terminal-error: #ff0000;
    --cell-w: 1ch;
    --cell-h: 24px;
    --cols: 80;
    --edge: calc(mod(100dvh, var(--cell-h)) / 2);
    --font-stack: "DADETO Sarasa", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  }

  * {
    box-sizing: border-box;
  }

  html,
  body {
    min-height: 100%;
  }

  body {
    background-color: var(--bg);
    background-image: linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px);
    background-size: 100% 3px;
    color: var(--terminal-fg);
    font-family: var(--font-stack);
    font-size: 16px;
    line-height: var(--cell-h);
    margin: 0;
    padding: 0;
    overflow-y: auto;
    text-rendering: geometricPrecision;
  }

  #container {
    width: min(100%, calc(var(--cols) * var(--cell-w)));
    width: min(round(down, 100%, var(--cell-w)), calc(var(--cols) * var(--cell-w)));
    margin-inline: auto;
    padding-block: var(--edge);
    font-kerning: none;
    font-variant-ligatures: none;
    overflow-wrap: anywhere;
    position: relative;
    background: transparent;
    overflow: hidden;
  }

  #container.toy-focus-mode-host {
    padding-block: 0;
    width: 100vw;
    max-width: 100vw;
    overflow: visible;
  }

  .entry {
    container-type: inline-size;
    display: grid;
    grid-template-columns: 5ch minmax(0, 1fr);
    padding-bottom: 0;
    gap: 0 1ch;
    align-items: start;
    font: 16px / var(--cell-h) var(--font-stack);
    letter-spacing: 0;
    tab-size: 1;
  }

  .entry.toy-focus-mode {
    width: 100%;
    min-height: 100dvh;
    max-width: 100%;
    margin-inline: 0;
    padding-inline: 1ch;
  }

  .entry.toy-focus-mode > .value {
    min-width: 0;
  }

  .entry:first-of-type {
    gap: 0 1ch;
  }

  .entry.nav-entry {
    gap: 0 1ch;
  }

  .key {
    font-weight: 700;
    color: var(--terminal-key-muted);
    text-align: right;
    padding: 0;
    transition: color 120ms ease;
  }

  .key:not(.article-title):hover {
    color: var(--terminal-key);
  }

  .value {
    text-align: left;
    color: var(--terminal-fg);
    min-width: 0;
  }

  .article-title {
    color: var(--terminal-bg);
    background-color: var(--terminal-accent);
  }

  .media {
    color: var(--terminal-success);
  }

  .footer {
    font-style: italic;
  }

  .full-width {
    white-space: nowrap;
    font-family: var(--font-stack);
    display: block;
    width: 100%;
    overflow: hidden;
    text-overflow: clip;
    line-height: var(--cell-h);
    color: var(--terminal-accent);
  }

  h1, h2, h3 {
    color: var(--terminal-heading);
    font-size: 16px;
    line-height: var(--cell-h);
    margin: 0;
    text-transform: uppercase;
  }

  img {
    width: auto;
    max-width: min(100%, calc(48 * var(--cell-w)));
    max-height: calc(18 * var(--cell-h));
    height: auto;
    display: block;
    filter: sepia(0.8) hue-rotate(151deg) saturate(2);
    object-fit: contain;
    object-position: center;
  }

  .value:has(> img),
  .value:has(> audio),
  p.value:has(> iframe) {
    display: block;
    width: min(100%, calc(56 * var(--cell-w)));
    min-height: var(--cell-h);
    padding: 0;
    background: var(--terminal-panel);
    box-shadow: inset 0 0 0 1px var(--terminal-border);
    overflow: hidden;
  }

  .entry > .value:has(> img:only-child) {
    display: grid;
    place-items: center;
    width: round(up, var(--image-width, 100%), var(--cell-w));
    height: round(up, var(--image-height), var(--cell-h));
  }

  .entry > .value > img:only-child {
    max-width: min(calc(100cqi - 6ch), 48ch);
  }

  .entry > .value:has(> audio) {
    width: min(100%, 48ch);
  }

  .entry > :is(.key, .value, .static-jsonl-table) {
    margin-block-end: var(--row-fill, 0px);
  }

  .entry > .static-jsonl-table {
    grid-column: 2;
    min-width: 0;
    overflow-x: auto;
  }

  .entry > .value:has(table) {
    overflow-x: auto;
  }

  .entry table {
    border-spacing: 0;
    width: max-content;
    font: inherit;
  }

  .entry :is(th, td) {
    padding: 0 1ch;
    text-align: left;
  }

  #container[data-grid]::after {
    content: "";
    position: absolute;
    inset: var(--edge) 0;
    pointer-events: none;
    background-image: linear-gradient(#0ff3 1px, transparent 1px),
                      linear-gradient(90deg, #0ff3 1px, transparent 1px);
    background-size: var(--cell-w) var(--cell-h);
  }

  p.value:has(> iframe) {
    height: calc(18 * var(--cell-h));
    padding: 0;
  }

  iframe {
    display: block;
    width: 100%;
    height: 100%;
  }

  audio {
    width: min(100%, calc(48 * var(--cell-w)));
    height: calc(2 * var(--cell-h));
    display: block;
  }

  p {
    margin: 0;
  }

  ul, .related-links {
    margin: 0;
    padding-left: 0;
    list-style-type: none;
  }
  
  ul li::before, .related-links li::before {
    content: "- ";
    color: var(--terminal-key);
  }

  .manual {
    display: grid;
    gap: var(--cell-h);
  }

  .manual-toggle {
    color: var(--terminal-key);
  }

  .manual-toggle-menu {
    color: var(--terminal-key);
    white-space: nowrap;
  }

  .manual-link {
    appearance: none;
    border: 0;
    background: transparent;
    color: var(--terminal-accent);
    cursor: pointer;
    font: inherit;
    padding: 0;
    text-decoration: none;
  }

  .manual-link:hover,
  .manual-link:focus {
    color: var(--terminal-hover);
    text-decoration: underline;
    outline: 0;
  }

  .manual-body {
    display: grid;
    gap: var(--cell-h);
  }

  .manual-markdown {
    display: block;
    font: inherit;
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .manual-markdown a {
    text-decoration: underline;
    text-underline-offset: 0.15em;
  }

  .manual-markdown a:hover,
  .manual-markdown a:focus-visible {
    color: var(--terminal-hover);
  }

  .manual-body[hidden] {
    display: none;
  }

  a {
    color: var(--terminal-accent);
    text-decoration: none;
  }

  a:hover,
  a:focus {
    color: var(--terminal-hover);
    text-decoration: underline;
    outline: 0;
  }

  h1 > a, h2 > a, h3 > a {
    color: var(--terminal-heading);
  }

  .warning {
    color: var(--terminal-warning);
  }

  .error {
    color: var(--terminal-error);
  }

  .success {
    color: var(--terminal-success);
  }

  .metadata {
    color: var(--terminal-key);
  }

  code {
    background-color: var(--terminal-panel);
    color: var(--terminal-accent);
  }

  pre:not(.header-banner) {
    background: linear-gradient(0deg, #00ffff, #ff00ff);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    overflow-x: auto;
    margin: var(--cell-h) 0;
  }

  code, pre {
    font: inherit;
    max-width: 100%;
  }

  .header-banner {
    background: linear-gradient(0deg, #00ffff, #ff00ff);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    margin: 0px;
    margin-bottom: var(--cell-h);
    overflow-x: auto;
  }

  #audio-controls {
    background-color: var(--terminal-panel);
    color: var(--terminal-accent);
    display: inline-block;
  }

  button {
    border: 0;
    box-shadow: inset 0 0 0 1px var(--terminal-border);
    border-radius: 0;
    padding: 0 1ch;
    min-height: var(--cell-h);
    background: var(--terminal-panel);
    color: var(--terminal-accent);
    cursor: pointer;
    font: inherit;
    line-height: var(--cell-h);
  }

  button:hover {
    text-decoration: underline;
  }

  button:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .audio-btn {
    height: calc(2 * var(--cell-h));
    margin-right: 1em;
  }

  blockquote {
    font-style: italic;
    padding: var(--cell-h) 2ch;
    margin: 0;
    background-color: #1a1a1a;
    position: relative;
  }

  .corner {
    position: absolute;
    display: block;
    width: 2ch;
    height: 1.5em;
  }

  .corner .h-line,
  .corner .v-line {
    position: absolute;
    background: var(--terminal-fg);
    display: block;
  }

  .h-line {
    height: 2px;
    width: 2ch;
  }

  .v-line {
    width: 2px;
    height: 1.5em;
  }

  .corner-tl {
    top: 0;
    left: 0;
  }

  .corner-tl .h-line {
    top: 0;
    left: 0;
  }

  .corner-tl .v-line {
    top: 0;
    left: 0;
  }

  .corner-tr {
    top: 0;
    right: 0;
  }

  .corner-tr .h-line {
    top: 0;
    right: 0;
  }

  .corner-tr .v-line {
    top: 0;
    right: 0;
  }

  .corner-bl {
    bottom: 0;
    left: 0;
  }

  .corner-bl .h-line {
    bottom: 0;
    left: 0;
  }

  .corner-bl .v-line {
    bottom: 0;
    left: 0;
  }

  .corner-br {
    bottom: 0;
    right: 0;
  }

  .corner-br .h-line {
    bottom: 0;
    right: 0;
  }

  .corner-br .v-line {
    bottom: 0;
    right: 0;
  }

  .release-beta {
    display: none;
  }

  .dendrite-form > div {
    display: flex;
    flex-direction: column;
    margin-bottom: var(--cell-h);
  }

  .dendrite-form label {
    margin-bottom: 0;
  }

  input:not([type="file"]):not([type="checkbox"]),
  textarea,
  select {
    display: block;
    width: 100%;
    min-height: var(--cell-h);
    background-color: var(--terminal-panel);
    color: var(--terminal-accent);
    border: 0;
    box-shadow: inset 0 0 0 1px var(--terminal-border);
    border-radius: 0;
    padding: 0 1ch;
    margin: 0;
    font: inherit;
    line-height: var(--cell-h);
    letter-spacing: 0;
    accent-color: var(--terminal-accent);
  }

  select {
    appearance: none;
    -webkit-appearance: none;
    padding-left: 1ch;
    padding-right: 3ch;
    background-image: none;
  }

  input:not([type="file"]):not([type="checkbox"]):focus,
  textarea:focus,
  select:focus {
    outline: 1px solid var(--terminal-hover);
    outline-offset: 0;
  }

  select.input,
  select.output {
    display: inline-block;
    width: auto;
    max-width: 100%;
    margin-right: 1ch;
  }

  .canvas-doodle-output {
    width: 100%;
    min-width: 0;
  }

  .canvas-doodle-output > canvas {
    display: block;
    width: 100%;
    height: auto;
    image-rendering: pixelated;
  }

  .select-wrapper {
    position: relative;
    display: inline-block;
    max-width: 100%;
  }

  .select-wrapper::after {
    content: "▾";
    position: absolute;
    inset-block: 0;
    inset-inline-end: 1ch;
    display: flex;
    align-items: center;
    pointer-events: none;
    color: inherit;
    opacity: 0.8;
    font-size: inherit;
  }

  .select-wrapper > select {
    display: block;
    inline-size: 100%;
    margin-right: 0;
  }

  input[type="checkbox"] {
    inline-size: 1ch;
    block-size: var(--cell-h);
    margin: 0 1ch 0 0;
    vertical-align: top;
    accent-color: var(--terminal-accent);
  }

  .auto-submit-label {
    display: inline-flex;
    align-items: flex-start;
    min-height: var(--cell-h);
    margin-left: 1ch;
    color: var(--terminal-fg);
  }

  .toy-focus-toggle {
    margin-right: 1ch;
  }

  .filter-button {
    cursor: pointer;
    transition: color 120ms ease;
  }

  .filter-button:hover {
    text-decoration: underline;
  }

  .filter-button.active {
    font-weight: bold;
  }

  .toy-textarea {
    display: block;
    width: 100%;
    min-height: calc(6 * var(--cell-h));
    box-sizing: border-box;
  }

  .realtime-voice-toy {
    border: 1px solid var(--terminal-border);
    padding: var(--cell-h) 1ch;
    background: var(--terminal-panel);
  }

  .realtime-voice-toy h3 {
    margin-top: 0;
  }

  .realtime-voice-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 1ch;
    margin: var(--cell-h) 0;
  }

  .realtime-voice-controls button {
    min-width: 12ch;
  }

  .mobile-controls-grid button {
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    touch-action: manipulation;
  }

  .mosslight-keypad-form {
    width: 100%;
    min-width: 0;
  }

  .mosslight-keypad-form > .mosslight-keypad {
    display: grid;
    grid-template-columns: auto auto;
    grid-template-areas: "dpad face" "system system";
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
    padding: 14px;
    border: 1px solid #566d68;
    border-radius: 16px;
    background: linear-gradient(145deg, #253b40, #152930);
    box-shadow: inset 0 1px #d4e5c51c, 0 8px 18px #080e1166;
  }

  .mosslight-keypad-dpad {
    grid-area: dpad;
    display: grid;
    grid-template: repeat(2, 48px) / repeat(3, 48px);
    gap: 4px;
  }

  .mosslight-keypad-button {
    min-width: 44px;
    min-height: 44px;
    border: 1px solid #728680;
    border-radius: 9px;
    color: #eef0dc;
    background: linear-gradient(145deg, #40575a, #263d42);
    box-shadow: inset 0 1px #ffffff20, 0 3px #0c1c22;
    font: 700 15px 'DM Mono', monospace;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    touch-action: manipulation;
  }

  .mosslight-keypad-button:active {
    transform: translateY(2px);
    box-shadow: inset 0 1px #ffffff20, 0 1px #0c1c22;
  }

  .mosslight-keypad-dpad .up { grid-area: 1 / 2; }
  .mosslight-keypad-dpad .left { grid-area: 2 / 1; }
  .mosslight-keypad-dpad .down { grid-area: 2 / 2; }
  .mosslight-keypad-dpad .right { grid-area: 2 / 3; }

  .mosslight-keypad-face {
    grid-area: face;
    display: flex;
    align-items: center;
    gap: 12px;
    transform: rotate(-18deg);
  }

  .mosslight-keypad-face .mosslight-keypad-button {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    border-color: #d3948e;
    background: linear-gradient(145deg, #a65564, #713e50);
    font-size: 19px;
  }

  .mosslight-keypad-face .b { transform: translateY(-7px); }

  .mosslight-keypad-system {
    grid-area: system;
    display: flex;
    gap: 8px;
    flex-basis: 100%;
    justify-content: center;
  }

  .mosslight-keypad-system .mosslight-keypad-button {
    min-width: 56px;
    min-height: 30px;
    padding: 4px 8px;
    border-radius: 999px;
    font-size: 8px;
  }

  @media (max-width: 480px) {
    .mosslight-keypad-form > .mosslight-keypad {
      gap: 8px;
      padding: 10px 8px;
    }

    .mosslight-keypad-dpad {
      grid-template: repeat(2, 44px) / repeat(3, 44px);
      gap: 2px;
    }

    .mosslight-keypad-face { gap: 6px; }
    .mosslight-keypad-face .mosslight-keypad-button {
      width: 48px;
      height: 48px;
      min-width: 48px;
      min-height: 48px;
    }

    .mosslight-keypad-system { gap: 4px; }
    .mosslight-keypad-system .mosslight-keypad-button {
      min-width: 48px;
      padding: 3px 5px;
      font-size: 7px;
    }
  }

  .realtime-voice-status {
    color: var(--terminal-success);
    font-weight: bold;
  }

  .realtime-voice-log {
    max-height: calc(8 * var(--cell-h));
    overflow: auto;
    padding-left: 3ch;
  }

  .nav-entry > .key {
    color: var(--terminal-success);
  }
`;

/**
 * Create the styles wrapper handle.
 * @returns {{ styles: typeof styles }} Styles exports.
 */
export function createStylesHandle() {
  return { styles };
}

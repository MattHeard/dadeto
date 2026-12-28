/**
 * Return the CSS styles used across generated pages.
 * @returns {string} Inline CSS rules.
 */
export function styles() {
  return STYLES;
}

/** Shared terminal typography and single-column reading grid. */
export const readingGrid = String.raw`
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
    --bg: #101214;
    --terminal-bg: #101214;
    --terminal-fg: #d4d4d4;
    --terminal-key: #33ccff;
    --terminal-key-muted: #6996a3;
    --terminal-heading: #ffffff;
    --terminal-accent: #00ffff;
    --terminal-hover: #33ffff;
    --terminal-panel: #1a1a1a;
    --terminal-warning: #ffbf47;
    --terminal-border: #416974;
    --muted: #75b9cc;
    --rule: #285962;
    --terminal-success: #66ff99;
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
    background-image: linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px);
    background-size: 100% 3px;
    color: var(--terminal-fg);
    font-family: var(--font-stack);
    font-size: 16px;
    line-height: var(--cell-h);
    margin: 0;
    padding: 0;
    width: round(down, 100%, var(--cell-w));
    margin-inline: auto;
    overflow-y: auto;
    text-rendering: geometricPrecision;
  }

  #container {
    width: min(100%, calc(var(--cols) * var(--cell-w)));
    /* Divide spare cells into 1 : phi, after centering fractional pixels. */
    margin-inline-start: max(0px, round(nearest, (100% - var(--cols) * var(--cell-w)) / 2.618033989, var(--cell-w)));
    padding-block: var(--edge);
    font-kerning: none;
    font-variant-ligatures: none;
    overflow-wrap: anywhere;
    position: relative;
    background: transparent;
    overflow: clip;
  }
`;

const STYLES =
  readingGrid +
  String.raw`
  /* Only expand beyond the reading measure for multi-column layouts. */
  #container:has(.layout-column + .layout-column) {
    width: 100%;
    margin-inline: 0;
  }
  .layout-board, .layout-stack {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--cell-h);
  }
  .layout-row, .layout-tools {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: var(--cell-h) 1ch;
  }
  .layout-column {
    --part: round(down, (100% + 1ch) / var(--count), 1ch);
    width: clamp(min(100%, 34ch), var(--part) - 1ch, 100%);
    min-width: 0;
  }
  @media (max-width: 560px) {
    .layout-column { width: 100%; }
  }
  .layout-tools {
    margin-bottom: var(--cell-h);
    row-gap: 0;
  }
  .layout-tools button, .layout-slot > button, .nav-entry .layout-action {
    color: var(--terminal-accent);
    background: transparent;
    margin: 0;
    padding-inline: 1ch;
  }
  .layout-panel > summary {
    color: var(--terminal-heading);
    cursor: pointer;
    background: var(--terminal-panel);
    padding-inline: 1ch;
    overflow-wrap: anywhere;
  }
  .layout-panel > summary:hover, .layout-board .layout-action:hover {
    color: var(--terminal-hover);
  }
  .layout-slot { position: relative; }
  .layout-slot > button { position: absolute; top: 0; right: 0; }
  .layout-board.editing .layout-slot > .layout-panel > summary { padding-right: 10ch; }
  .select-wrapper.layout-choice { display: block; width: 100%; margin: var(--cell-h) 0; }
  .layout-column:last-child > .layout-tools > .layout-merge,
  .layout-board:not(.editing) :is(.layout-tools, .layout-slot > button) { display: none; }
  .layout-slot article.entry:not(.toy-focus-mode) { display: grid !important; }
  @media (pointer: coarse) {
    .layout-panel > summary { line-height: calc(2 * var(--cell-h)); }
    .layout-board :is(.layout-action, .layout-picker) { min-height: calc(2 * var(--cell-h)); }
  }

  #container.toy-focus-mode-host {
    padding-block: 0;
    margin-inline: 0;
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

  .key:not(.article-title):has(+ :is(.value, .manual):is(:hover, :focus-within)),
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
    user-select: none;
    font-size: 0;
    height: var(--cell-h);
    background: linear-gradient(var(--rule), var(--rule)) center / 100% 1px no-repeat;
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

  .manual-link::before { content: "["; }
  .manual-link::after { content: "]"; }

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
    color: var(--muted);
  }

  code {
    background-color: var(--terminal-panel);
    color: var(--terminal-accent);
  }

  pre:not(.manual-markdown) {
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

  html { scroll-padding-top: var(--cell-h); }

  ::selection { background: var(--terminal-accent); color: var(--bg); }

  .masthead {
    position: sticky;
    top: 0;
    z-index: 3;
    height: calc(4 * var(--cell-h));
    container-type: inline-size;
    pointer-events: none;
  }

  .masthead a {
    display: block;
    height: calc(3 * var(--cell-h));
    position: relative;
    pointer-events: auto;
    overflow: clip;
    background: var(--bg);
    color: var(--terminal-accent);
    text-decoration: none;
    transition: height 320ms cubic-bezier(.22,.85,.25,1);
  }

  .masthead a::after {
    content: "";
    position: absolute;
    inset: auto 0 0;
    height: 1px;
    background: linear-gradient(90deg, var(--rule), #00ffff, #bc71ff, var(--rule), #00ffff);
    background-size: 200% 100%;
    animation: sweep 12s ease-in-out infinite alternate;
  }

  .wordmark, .short-name {
    display: block;
    position: absolute;
    inset: 0 0 auto 6ch;
    transition: opacity 200ms ease, transform 320ms cubic-bezier(.22,.85,.25,1);
  }

  .wordmark {
    color: transparent;
    background: linear-gradient(105deg, #ed65fa, #9894ff, #36efff, #8bffef, #bb75ff);
    background-size: 180% 100%;
    background-clip: text;
    animation: sweep 14s ease-in-out infinite alternate;
    font-weight: 400;
    line-height: var(--cell-h);
  }

  .wide-name, .small-name { white-space: pre; }
  .small-name { display: none; }
  .short-name { opacity: 0; transform: translateY(1lh); letter-spacing: 1ch; }
  .masthead.collapsed {
    margin-block: calc(0px - var(--edge)) var(--edge);
  }
  .masthead.collapsed a { height: var(--cell-h); }
  .masthead.collapsed .wordmark { opacity: 0; transform: translateY(-1lh); }
  .masthead.collapsed .short-name { opacity: 1; transform: none; }
  .toy-focus-mode-host .masthead { display: none; }

  @container (width < 66ch) {
    .wide-name { display: none; }
    .small-name { display: inline; }
  }

  @container (width < 46ch) {
    .wordmark { inset-inline-start: 0; text-align: center; }
  }

  @container (width < 39ch) {
    .wordmark { display: none; }
    .short-name { opacity: 1; transform: none; inset-inline-start: 0; letter-spacing: 1ch; text-align: center; }
    .masthead:not(.collapsed) .short-name { transform: translateY(1lh); }
  }

  @media (max-height: 480px) {
    .masthead { height: calc(2 * var(--cell-h)); }
    .masthead a { height: var(--cell-h); }
    .wordmark { display: none; }
    .short-name, .masthead:not(.collapsed) .short-name { opacity: 1; transform: none; }
  }

  @keyframes sweep { to { background-position: 100% 50%; } }
  @keyframes mark {
    from { background: var(--terminal-heading); }
    to { background: var(--terminal-accent); }
  }

  article:target .article-title { animation: mark 1.2s ease-out; }
  .full-width.key { background-image: linear-gradient(var(--terminal-accent),var(--terminal-accent)); }
  .masthead + .entry { margin-bottom: var(--cell-h); }
  .nav-entry:has(.filter-button) { margin-bottom: calc(2 * var(--cell-h)); }
  article.entry { padding-bottom: var(--cell-h); }
  article .key:has(+ .metadata) + .metadata:not(:has(+ .key + .metadata)),
  .entry > .manual { margin-block-end: calc(var(--cell-h) + var(--row-fill, 0px)); }
  .entry p + p { margin-block-start: var(--cell-h); }
  .entry > .manual, .entry .key:has(+ .manual) { margin-block-start: var(--cell-h); }
  .entry a[href^="http"]:visited { color: #b7a3dc; }

  @media (prefers-reduced-motion: reduce) {
    .masthead a, .masthead *, .masthead a::after, article:target .article-title,
    .entry .key, .entry .filter-button { animation: none; transition: none; }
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

  .nav-entry .metadata {
    display: flex;
    flex-wrap: wrap;
    gap: 0 2ch;
    align-items: center;
  }

  .filter-button {
    border: 0;
    box-shadow: none;
    background: transparent;
    padding: 0;
  }

  .value:has(> .toy-swap-toggle) {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1ch;
    align-items: center;
    padding-block: var(--cell-h);
  }

  .toy-focus-toggle, .auto-submit-label { margin-inline: 0; }

  .entry :is(button, input, select, textarea):enabled:hover {
    box-shadow: inset 0 0 0 1px var(--terminal-accent);
  }

  .entry :focus-visible, .masthead a:focus-visible {
    outline: 2px solid var(--terminal-heading);
    outline-offset: -2px;
  }

  .entry button:enabled:active, .entry button[aria-pressed="true"], .filter-button.active {
    color: var(--bg);
    background: var(--terminal-accent);
    font-weight: bold;
  }

  @media (pointer: coarse) {
    .entry :is(button, select, input:not([type="checkbox"]), .auto-submit-label) {
      min-height: calc(2 * var(--cell-h));
    }
    .auto-submit-label { align-items: center; }
    .key:has(+ .manual, + .value > :is(.filter-button, .select-wrapper)) {
      line-height: calc(2 * var(--cell-h));
    }
  }

  .toy-file-input, .toy-file-input::file-selector-button {
    font: inherit;
    max-width: 100%;
    color: var(--terminal-fg);
  }

  .toy-file-input::file-selector-button {
    padding: 0 1ch;
    margin-right: 1ch;
    border: 0;
    background: var(--terminal-panel);
    box-shadow: inset 0 0 0 1px var(--terminal-border);
    color: var(--terminal-accent);
    cursor: pointer;
    min-height: calc(2 * var(--cell-h));
  }

  .entry :is(input, select, textarea):disabled { opacity: .65; }
  .entry input[type="range"] { padding-inline: 0; }
  .entry fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
  .entry legend { color: var(--muted); padding: 0; }

  .toy-textarea {
    display: block;
    width: 100%;
    min-height: calc(6 * var(--cell-h));
    box-sizing: border-box;
  }

  .realtime-voice-toy {
    box-shadow: inset 0 0 0 1px var(--terminal-border);
    padding: var(--cell-h) 1ch;
    background: var(--terminal-panel);
  }

  .realtime-voice-toy h3 {
    margin-top: 0;
  }

  .realtime-voice-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1ch;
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
    width: 100%;
    padding-block: var(--cell-h);
    row-gap: var(--cell-h);
    box-shadow: inset 0 1px var(--rule), inset 0 -1px var(--rule);
  }

  .mosslight-keypad-dpad {
    grid-area: dpad;
    display: grid;
    grid-template: repeat(2, calc(2 * var(--cell-h))) / repeat(3, 6ch);
    gap: 0 1ch;
  }

  .mosslight-keypad-button {
    width: 6ch;
    height: calc(2 * var(--cell-h));
    font-weight: bold;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    touch-action: manipulation;
  }

  .mosslight-keypad-dpad .up { grid-area: 1 / 2; }
  .mosslight-keypad-dpad .left { grid-area: 2 / 1; }
  .mosslight-keypad-dpad .down { grid-area: 2 / 2; }
  .mosslight-keypad-dpad .right { grid-area: 2 / 3; }

  .mosslight-keypad-face, .mosslight-keypad-system {
    display: flex;
    gap: 1ch;
    justify-content: center;
  }

  .mosslight-keypad-face { grid-area: face; }
  .mosslight-keypad-face button { box-shadow: inset 0 0 0 1px var(--terminal-accent); }
  .mosslight-keypad-system { grid-area: system; }
  .mosslight-keypad-system button { color: var(--muted); }

  @container (width < 40ch) {
    .mosslight-keypad-dpad { column-gap: 0; }
  }

  @container (width < 38ch) {
    .mosslight-keypad-form > .mosslight-keypad {
      grid-template-columns: 1fr;
      grid-template-areas: "dpad" "face" "system";
      justify-items: center;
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

  /* Give the method selector its own line, separate from the editable field. */
  .value > .select-wrapper:has(> :is(.input, .output)) {
    display: block;
    width: min(100%, 25ch);
    margin-bottom: var(--cell-h);
    color: var(--terminal-accent);
  }

  .value > .select-wrapper > :is(.input, .output) {
    background-color: var(--bg);
    box-shadow: inset 0 -1px var(--terminal-border);
    padding-left: 0;
  }

  .value > .select-wrapper:focus-within::after { color: var(--terminal-heading); }

  .entry .value :is(input:not([type="checkbox"]), textarea, select) {
    min-width: 0;
    max-width: 100%;
    caret-color: var(--terminal-accent);
  }

  .entry .value :is(input[type="text"], input[type="number"], textarea) {
    color: var(--terminal-heading);
    background-color: var(--terminal-panel);
  }

  .entry :is(input, textarea)::placeholder { color: var(--terminal-key-muted); opacity: 1; }
  .entry textarea { padding-block: var(--cell-h); resize: vertical; }
  .entry :is(textarea, pre) { tab-size: 2; }
  .entry input[type="number"] { text-align: right; }

  .entry :is(.life-seed-form, .object-minute-form, .real-hourly-wage-form-group,
    .dendrite-form:not(.joycon-mapper-form, .mosslight-keypad-form)) {
    display: grid;
    gap: var(--cell-h);
    grid-template-columns: minmax(0, 1fr);
  }

  .entry :is(.life-seed-form, .dendrite-form, .real-hourly-wage-form-group) > div:has(> label),
  .entry .object-minute-form > label {
    display: grid;
    align-items: baseline;
    grid-template-columns: minmax(0, 1fr);
    gap: 0 2ch;
    margin: 0;
    color: var(--muted);
  }

  .entry :is(.life-seed-form, .object-minute-form, .dendrite-form) :is(label, div):focus-within > :is(label, span) {
    color: var(--terminal-accent);
  }

  .entry :is(.dendrite-form, .life-seed-form, .object-minute-form) input[type="checkbox"] {
    align-self: center;
    width: 2ch;
  }

  .entry .real-hourly-wage-form-group {
    gap: 0;
  }

  .entry h4 {
    font: inherit;
    font-weight: bold;
    color: var(--terminal-heading);
    margin: 0;
  }

  .entry .kv-row, .entry .moderator-rating-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0 1ch;
    margin-bottom: var(--cell-h);
  }

  .kv-row input, .moderator-rating-row input { grid-column: 1 / -1; }
  .kv-row button { min-width: 5ch; }
  .kv-row > .select-wrapper { grid-column: 1 / -1; grid-row: 4; }
  .moderator-rating-row .select-wrapper { min-width: 0; }
  .moderator-rating-row button { color: var(--terminal-fg); }

  @container (min-width: 56ch) {
    .entry :is(.life-seed-form, .dendrite-form, .real-hourly-wage-form-group) > div:has(> label),
    .entry .object-minute-form > label {
      grid-template-columns: 24ch minmax(0, 1fr);
    }
    .entry .kv-row { grid-template-columns: 16ch minmax(0, 1fr) 5ch 5ch; }
    .kv-row input { grid-column: auto; }
    .kv-row > .select-wrapper { grid-column: 2 / -1; grid-row: 2; }
    .entry .moderator-rating-row { grid-template-columns: 1fr 1fr; }
    .moderator-rating-row input { grid-column: auto; }
    .moderator-rating-row input:nth-child(3) { grid-column: 1 / -1; }
  }

  .mobile-controls-grid {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-h) 1ch;
  }

  .mobile-controls-grid button { flex: 0 0 9ch; }
  .entry :is(.keyboard-capture-form, .gamepad-capture-form, .mobile-controls-grid) button {
    min-height: calc(2 * var(--cell-h));
  }
  .entry :is(.keyboard-capture-form, .gamepad-capture-form) button { width: 100%; }
  .entry .mosslight-keypad-form > .mosslight-keypad { margin: 0; }
  .entry .mosslight-keypad-button { font-size: inherit; }
  .entry .mosslight-keypad-button.a { color: var(--terminal-success); }
  .entry .mosslight-keypad-button:active { color: var(--bg); }

  /* Keep prose selectable and scroll long code, tables and boards locally. */
  .entry .value:has(> div.output) { overflow: visible; }
  .entry div.output { min-width: 0; max-width: 100%; }
  .entry div.output:not(.error) > :not(.error, .warning, button) { color: var(--terminal-fg); }
  .entry div.output > p { white-space: pre-wrap; overflow-wrap: anywhere; }
  .entry div.output > button { min-height: calc(2 * var(--cell-h)); }

  .entry div.output pre {
    background: var(--terminal-panel);
    -webkit-text-fill-color: currentColor;
    padding: var(--cell-h) 1ch;
    margin: 0;
    overflow: auto;
    max-height: calc(18 * var(--cell-h));
    white-space: pre;
    box-shadow: inset 2px 0 var(--rule);
  }

  .entry .value:has(select.output :is([value="tic-tac-toe"], [value^="battleship-"]):checked) div.output > pre {
    width: max-content;
    max-width: 100%;
    margin-inline: auto;
    padding-inline: 2ch;
    color: var(--terminal-accent);
    box-shadow: inset 0 0 0 1px var(--terminal-border);
  }

  .entry :is(.graph-plot-output, .canvas-doodle-output) {
    display: grid;
    place-items: center;
    background: var(--terminal-panel);
  }

  .entry :is(.graph-plot-output, .canvas-doodle-output) canvas {
    max-width: 100%;
    min-width: 0;
  }

  /* Center the 1200 by 800 drawing surface in the next whole row. */
  .value:has([data-paint-surface]) { container-type: inline-size; }
  .entry [data-paint-surface] {
    --paint-padding: 0;
    --drawing-height: min(100cqw * 2 / 3, 100dvh - 150px);
    display: grid;
    grid-template-rows: auto round(up, var(--drawing-height), var(--cell-h));
    align-items: center;
  }
  .entry [data-paint-surface] summary { line-height: calc(2 * var(--cell-h)); color: var(--terminal-accent); }
  .entry [data-paint-surface] label {
    display: flex;
    gap: 1ch;
    align-items: center;
    min-height: calc(2 * var(--cell-h));
  }
  .entry [data-paint-surface] input[type="color"] { width: 6ch; padding: 0; }
  .entry [data-paint-surface] input[type="range"] { width: 12ch; }

  .entry :is(.ledger-ingest-output, .real-hourly-wage-output, .joycon-mapping-output) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--cell-h);
  }
  .entry :is(.ledger-ingest-section, .real-hourly-wage-section) { min-width: 0; }
  .entry :is(.ledger-ingest-output, .real-hourly-wage-output, .joycon-mapping-output) h3 {
    color: var(--terminal-accent);
  }

  .ledger-ingest-transactions-table-host {
    overflow: auto;
    max-height: calc(18 * var(--cell-h));
  }
  .ledger-ingest-transactions-head {
    position: sticky;
    top: 0;
    background-color: var(--terminal-panel);
    color: var(--muted);
  }

  .entry .real-hourly-wage-table {
    table-layout: fixed;
    width: 100%;
  }
  .entry .real-hourly-wage-value { text-align: right; }

  .entry :is(.ledger-ingest-overview-row, .joycon-mapping-row) {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    padding-inline: 1ch;
    gap: 1ch;
    align-items: baseline;
  }

  .entry :is(.ledger-ingest-overview-value, .joycon-mapping-row span, .real-hourly-wage-value) {
    text-align: right;
    color: var(--terminal-heading);
    font-variant-numeric: tabular-nums;
  }
  .entry :is(.ledger-ingest-overview-label, .joycon-mapping-row strong, .real-hourly-wage-label) {
    color: var(--muted);
    font-weight: normal;
  }
  .entry :is(.ledger-ingest-overview-row, .joycon-mapping-row, .real-hourly-wage-row, .ledger-ingest-transactions-row):nth-child(odd) {
    background-color: var(--terminal-panel);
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

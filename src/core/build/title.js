/**
 * Responsive terminal masthead
 * @module title
 */

/**
 * Preserve the wordmark through the HTML formatter.
 * @returns {string} Header banner HTML.
 */
export function headerBanner() {
  return `<header class="masthead" id="top">
  <h1 aria-label="Matt Heard">
    <a href="#top" aria-label="Matt Heard — back to top">
      <span class="wordmark" aria-hidden="true">
        <span class="wide-name">${`█▄ ▄█ ▄▀▀▀▄ ▀▀█▀▀ ▀▀█▀▀       █   █ █▀▀▀▀ ▄▀▀▀▄ █▀▀▀▄ █▀▀▀▄
█ ▀ █ █▀▀▀█   █     █         █▀▀▀█ █▀▀▀  █▀▀▀█ █▀▀█  █   █
▀   ▀ ▀   ▀   ▀     ▀         ▀   ▀ ▀▀▀▀▀ ▀   ▀ ▀   ▀ ▀▀▀▀`
          .replaceAll(' ', '&#32;')
          .replaceAll('\n', '&#10;')}</span>
        <span class="small-name">${`█▄█ ▄▀▄ ▀█▀ ▀█▀     █ █ █▀▀ ▄▀▄ █▀▄ █▀▄
█▝█ █▀█  █   █      █▀█ █▀  █▀█ █▀▄ █ █
▀ ▀ ▀ ▀  ▀   ▀      ▀ ▀ ▀▀▀ ▀ ▀ ▀ ▀ ▀▀`
          .replaceAll(' ', '&#32;')
          .replaceAll('\n', '&#10;')}</span>
      </span>
      <span class="short-name">MATT HEARD</span>
    </a>
  </h1>
</header>`;
}

/**
 * Create the title wrapper handle.
 * @returns {{ headerBanner: typeof headerBanner }} Title exports.
 */
export function createTitleHandle() {
  return { headerBanner };
}

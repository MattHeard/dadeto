import { styles } from './styles.js';

/**
 * Create the <head> section for the generated page.
 * @returns {string} HTML for the head element.
 */
export function headElement() {
  return `<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width">
  <title>Matt Heard</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Sono:wght@200..800&display=swap" rel="stylesheet">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
  <link rel="icon" href="/favicon.ico" type="image/x-icon">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="icon" type="image/png" sizes="192x192" href="/android-chrome-192x192.png">
  <link rel="icon" type="image/png" sizes="512x512" href="/android-chrome-512x512.png">
  <link rel="manifest" href="/site.webmanifest">
  <style>${styles()}</style>
  <script type="module">
    const grid = document.getElementById('container');
    if (grid && 'ResizeObserver' in window) {
      // Measure children independently of their wrappers and outer margins.
      const observer = new ResizeObserver(entries => {
        const row = parseFloat(getComputedStyle(grid).lineHeight);
        for (const { target, contentRect, borderBoxSize } of entries) {
          if (target.matches('img')) {
            const box = target.parentElement.style;
            box.setProperty('--image-width', contentRect.width + 'px');
            box.setProperty('--image-height', contentRect.height + 'px');
          } else {
            const size = borderBoxSize[0].blockSize;
            const fill = Math.ceil(size / row) * row - size;
            if (fill || target.style.getPropertyValue('--row-fill')) {
              target.style.setProperty('--row-fill', fill + 'px');
            }
          }
        }
      });
      for (const item of grid.querySelectorAll('.entry > :is(.key, .value, .static-jsonl-table)')) {
        observer.observe(item.querySelector(':scope > img:only-child') || item);
      }
      for (const content of grid.querySelectorAll('.home-content')) {
        observer.observe(content);
      }
    }
    window.interactiveComponents = [];
    window.addComponent = (id, modulePath, functionName) => {
      const component = { id, modulePath, functionName };
      window.interactiveComponents.push(component);
      return component;
    };
  </script>
  <script type="module">
    const masthead = document.querySelector('.masthead');
    if (masthead) {
      const update = () => masthead.classList.toggle('collapsed', scrollY > 0);
      update();
      addEventListener('scroll', update, { passive: true });
      addEventListener('pageshow', update);
      masthead.querySelector('a').addEventListener('click', event => {
        event.preventDefault();
        scrollTo(0, 0);
      });
    }

    // Keep published bookmarks working after the 2026 key migration.
    const previousKeys = {
      "COMM1": "THEC1",
      "THRF1": "THRE1",
      "AGRR1": "AGRI1",
      "ATLS1": "ATLA1",
      "CHAT1": "OPEN1",
      "MUD1": "DYNA1",
      "TETRA1": "TETR1",
      "HTHP1": "HIGH1",
      "SCN1": "SUPP1",
      "BCC1": "BILL1"
    };
    function restoreAnchor() {
      const [key, ...suffix] = location.hash.slice(1).split('-');
      if (!Object.hasOwn(previousKeys, key)) return;
      const id = [previousKeys[key], ...suffix].join('-');
      const target = document.getElementById(id);
      if (target) {
        history.replaceState(history.state, '', '#' + id);
        target.scrollIntoView();
      }
    }
    restoreAnchor();
    addEventListener('hashchange', restoreAnchor);

    const modes = [...document.querySelectorAll('.filter-button')];
    function selectMode(button) {
      for (const mode of modes) mode.setAttribute('aria-pressed', String(mode === button));
    }
    for (const mode of modes) {
      mode.addEventListener('click', () => {
        selectMode(mode);
        history.replaceState({ ...history.state, blogView: mode.dataset.filter }, '');
      });
    }
    addEventListener('load', () => {
      const saved = modes.find(mode => mode.dataset.filter === history.state?.blogView);
      if (saved) saved.click();
      else if (modes.length) selectMode(modes[0]);
    });
  </script>
</head>`;
}

/**
 * Create the head wrapper handle.
 * @returns {{ headElement: typeof headElement }} Head exports.
 */
export function createHeadHandle() {
  return { headElement };
}

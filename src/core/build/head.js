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
    }
    window.interactiveComponents = [];
    window.addComponent = (id, modulePath, functionName) => {
      const component = { id, modulePath, functionName };
      window.interactiveComponents.push(component);
      return component;
    };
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

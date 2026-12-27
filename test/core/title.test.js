import {
  createTitleHandle,
  headerBanner,
} from '../../src/logic/core/build/title.js';

describe('title banner', () => {
  it('renders the complete accessible banner structure', () => {
    const banner = headerBanner();
    expect(banner).toContain('<header class="masthead" id="top">');
    expect(banner).toContain('<h1 aria-label="Matt Heard">');
    expect(banner).toContain('class="wide-name"');
    expect(banner).toContain('class="small-name"');
    expect(banner).toContain('<span class="short-name">MATT HEARD</span>');
  });

  it('exposes the banner through the title handle', () => {
    const handle = createTitleHandle();
    expect(handle.headerBanner).toBe(headerBanner);
    expect(handle.headerBanner()).toBe(headerBanner());
  });
});

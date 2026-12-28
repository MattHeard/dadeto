import { checkHomepageGrid } from './duospace.helpers';
import { headElement } from '../../src/logic/core/build/head.js';

import { headerBanner } from '../../src/logic/core/build/title.js';

// The cloud runner ships the source tree without the built public directory.
checkHomepageGrid(`<!doctype html><html>${headElement()}<body><div id="container">${headerBanner()}
  <div class="entry nav-entry"><div class="key">nav</div><p class="value">links</p></div>
  <article class="entry"><div class="key">illus</div><div class="value"><img alt="sample" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%228%22 height=%2224%22/%3E"></div></article>
</div></body></html>`);

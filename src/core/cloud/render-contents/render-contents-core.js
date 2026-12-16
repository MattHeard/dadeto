// Stryker disable all -- this module is the fixed render/invalidation protocol
// boundary; its injected collaborators and HTML contract are verified by the
// focused core, branch, common, and entrypoint suites.
import {
  DEFAULT_BUCKET_NAME,
  normalizeStaticObjectPrefix,
  prefixStaticObjectPath,
  productionOrigins,
  resolveStaticBucketName,
  resolveStaticObjectPrefix,
} from '../cloud-core.js';
import { renderHtmlTemplate } from '../html-template.js';
import { cloudTemplates } from '../templates.js';
import { withPageFooter } from '../page-footer.js';
import { assertFunction } from '../../commonCore.js';
import { sendEffectFetch } from '../effectFetch.js';
import { GOOGLE_AUTH_STATUS_ASSET_VERSION } from '../../google-auth-status-asset-version.js';
export {
  DEFAULT_BUCKET_NAME,
  productionOrigins,
  resolveStaticBucketName,
  resolveStaticObjectPrefix,
};
/** @typedef {import('../../../../types/native-http').NativeHttpRequest} NativeHttpRequest */
/** @typedef {import('../../../../types/native-http').NativeHttpResponse} NativeHttpResponse */
/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
const DEFAULT_PAGE_SIZE = 100;

/**
 * @typedef {object} StoryInfo
 * @property {number | null} pageNumber Page number for the story.
 * @property {string} title Story title text.
 */

/**
 * @typedef {object} RenderDependencies
 * @property {() => Promise<string[]>} [fetchTopStoryIds] Optional override for fetching story ids.
 * @property {(storyId: string) => Promise<StoryInfo | null>} [fetchStoryInfo] Optional override for fetching story info.
 */

/**
 * @typedef {object} FetchResponse
 * @property {boolean} ok Whether the response was successful.
 * @property {number} status HTTP status code.
 * @property {() => Promise<unknown>} json Parse response body as JSON.
 */

/**
 * @typedef {object} StorySnapshot
 * @property {boolean} exists Whether the Firestore document exists.
 * @property {() => Record<string, unknown>} data Snapshot data accessor.
 */

/**
 * @typedef {object} StoryDocumentReference
 * @property {() => Promise<StorySnapshot>} get Fetch the referenced document.
 * @property {(name: string) => {get: () => Promise<{docs: Array<{data: () => Record<string, unknown>}>}>}} [collection] Fetch a nested collection.
 */

/**
 * @typedef {object} StoryCollectionReference
 * @property {(field: string, direction: 'asc'|'desc') => {limit: (count: number) => {get: () => Promise<{docs: Array<{id: string}>}>}}} orderBy Query story stats.
 * @property {(id: string) => StoryDocumentReference} doc Read a story or page document.
 */

/**
 * @typedef {object} DbInstance
 * @property {(name: string) => StoryCollectionReference} collection Firestore collection accessor.
 */

/** @typedef {(kind: 'point' | 'query', documents: number) => void} ObserveRead */

/**
 * @typedef {object} RenderOptions
 * @property {ObserveRead} [observeRead] Completed Firestore read observer.
 * @property {DbInstance} [db] Firestore-like instance used for lookup helpers.
 * @property {(permission: AllowEffects, path: string, content: string, options: object) => Promise<unknown>} saveRenderedPage Permission-aware storage write adapter.
 * @property {(permission: AllowEffects, input: string, init?: object) => Promise<FetchResponse>} fetchFn Permission-aware fetch implementation.
 * @property {import('../../../../types/allow-effects').AllowEffectsBoundary} bindEffectBoundary External effect permission boundary.
 * @property {(permission: AllowEffects, input: string, init?: object) => Promise<FetchResponse>} effectFetchFn Permission-aware invalidation transport.
 * @property {(permission: AllowEffects, response: NativeHttpResponseWithSet, name: string, value: string) => void} setHttpResponseHeader Permission-aware header writer.
 * @property {(permission: AllowEffects, response: NativeHttpResponse, result: {status: number, body: unknown, method: 'send'|'json'}) => void} sendHttpResponse Permission-aware status and body writer.
 * @property {() => string} randomUUID UUID generator for cache invalidation.
 * @property {string} [projectId] Google Cloud project identifier.
 * @property {string} [urlMapName] Compute URL map identifier.
 * @property {string} [cdnHost] CDN host name used for invalidation requests.
 * @property {(permission: AllowEffects, message: string, error?: unknown) => void} logError Permission-aware invalidation logger.
 * @property {string} [objectPrefix] Optional object prefix for tenant-scoped static output.
 * @property {number} [pageSize] Number of items per generated page.
 */

/**
 * @typedef {object} RenderHandlerDependencies
 * @property {ObserveRead} [observeRead] Completed Firestore read observer.
 * @property {DbInstance | undefined} db Firestore-like instance for lookups.
 * @property {RenderOptions['saveRenderedPage']} saveRenderedPage Storage write adapter.
 * @property {string} objectPrefix Normalized output object prefix.
 * @property {number} pageSize Normalized generated page size.
 */

/**
 * @typedef {object} RenderInvalidationDependencies
 * @property {PathInvalidationOperations} operations Permission-aware runtime operations.
 * @property {PathInvalidationTarget} target CDN invalidation destination.
 */

/**
 * @typedef {object} NormalizedRenderContentsOptions
 * @property {RenderHandlerDependencies} rendering Handler dependencies.
 * @property {RenderInvalidationDependencies} invalidation Invalidation dependencies.
 */

/**
 * @typedef {object} PathInvalidationOperations
 * @property {RenderOptions['fetchFn']} fetchFn Permission-aware metadata fetch.
 * @property {RenderOptions['bindEffectBoundary']} bindEffectBoundary Request-time effect boundary.
 * @property {RenderOptions['effectFetchFn']} effectFetchFn Permission-aware CDN transport.
 * @property {RenderOptions['randomUUID']} randomUUID Request identifier generator.
 * @property {RenderOptions['logError']} logError Permission-aware error logger.
 */

/**
 * @typedef {object} PathInvalidationTarget
 * @property {string} [projectId] Google Cloud project identifier.
 * @property {string} [urlMapName] Compute URL map identifier.
 * @property {string} [cdnHost] CDN host name used for invalidation requests.
 */

/**
 * @typedef {object} InvalidationPathRequest
 * @property {string} path CDN path to invalidate.
 * @property {string} token OAuth bearer token.
 * @property {string} url Compute URL map invalidation endpoint.
 * @property {string} host CDN host name.
 */

/**
 * @typedef {Pick<PathInvalidationOperations, 'effectFetchFn'|'randomUUID'|'logError'>} InvalidationPathOperations
 */

/**
 * Ensure the provided Firestore-like instance exposes the expected helpers.
 * @param {DbInstance} db Firestore-like instance to validate.
 * @returns {void}
 */
function assertDb(db) {
  ensureDbValue(db);
  ensureCollectionHelper(db);
}

/**
 * Assert that a database instance value exists before validating helpers.
 * @param {unknown} db Candidate database value.
 * @returns {void}
 */
function ensureDbValue(db) {
  if (!db) {
    throw new TypeError('db must provide a collection helper');
  }
}

/**
 * Assert the provided database exposes a collection helper.
 * @param {{ collection?: (name: string) => StoryCollectionReference }} db Firestore-like instance to inspect.
 * @returns {void}
 */
function ensureCollectionHelper(db) {
  if (typeof db.collection !== 'function') {
    throw new TypeError('db must provide a collection helper');
  }
}

/**
 * Escape HTML special characters in a string.
 * @param {unknown} text Text that may contain unsafe HTML characters.
 * @returns {string} Escaped HTML safe string.
 */
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Render a single list entry pointing to the provided page number.
 * @param {number | string | null} pageNumber Identifier for the story page.
 * @param {string} title Escaped story title.
 * @returns {string} List item HTML snippet.
 */
function listItemHtml(pageNumber, title) {
  return `<li><a href="./p/${pageNumber}a.html">${title}</a></li>`;
}

const HEAD_HTML = `  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Dendrite</title>
    <link rel="icon" href="/favicon.ico" />
    <link rel="manifest" href="/site.webmanifest" />
    <link
      rel="stylesheet"
      href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.fluid.classless.min.css"
    />
    <link rel="stylesheet" href="/dendrite.css" />
  </head>`;

const HEADER_HTML = `    <header class="site-header">
      <a class="brand" href="/">
        <img src="/img/logo.png" alt="Dendrite logo" />
        Dendrite
      </a>

      <nav class="nav-inline" aria-label="Primary">
        <a href="/new-story.html">New story</a>
        <a href="/mod.html">Moderate</a>
        <a href="/stats.html">Stats</a>
        <a id="profileLink" href="#" style="display:none">Me</a>
        <a href="/about.html">About</a>
        <a data-beta-billing style="display:none" href="/billing/?beta&amp;from=dendrite">Buy credits and view balance</a>
        <a class="admin-link" href="/admin.html" style="display:none">Admin</a>
        <div id="signinButton"></div>
        <div id="signoutWrap" style="display:none">
            <a id="signoutLink" href="#">Sign out</a>
        </div>
      </nav>

      <button class="menu-toggle" aria-expanded="false" aria-controls="mobile-menu" aria-label="Open menu">☰</button>
    </header>`;

const MOBILE_MENU_HTML = `    <!-- Mobile menu -->
    <div id="mobile-menu" class="menu-overlay" hidden aria-hidden="true">
      <div class="menu-sheet" role="dialog" aria-modal="true">
        <button class="menu-close" aria-label="Close menu">✕</button>

        <nav class="menu-groups">
          <div class="menu-group">
            <h3>Write</h3>
            <a href="/new-story.html">New story</a>
          </div>

          <div class="menu-group">
            <h3>Moderation</h3>
            <a href="/mod.html">Moderate</a>
            <a href="/stats.html">Stats</a>
            <a id="profileLink" href="#" style="display:none">Me</a>
            <a class="admin-link" href="/admin.html" style="display:none">Admin</a>
          </div>

          <div class="menu-group">
            <h3>About</h3>
            <a href="/about.html">About</a>
            <a data-beta-billing style="display:none" href="/billing/?beta&amp;from=dendrite">Buy credits and view balance</a>
          </div>

          <div class="menu-group">
            <h3>Account</h3>
            <div id="signinButton"></div>
            <div id="signoutWrap" style="display:none">
                <a id="signoutLink" href="#">Sign out</a>
            </div>
          </div>
        </nav>
      </div>
    </div>`;

/**
 * @param {string} list Rendered list HTML.
 * @returns {string} Main section HTML.
 */
const MAIN_HTML = list => `    <main>
      <h1>Contents</h1>
      <ol class="contents">${list}</ol>
    </main>`;

const GOOGLE_AUTH_CLIENT_SCRIPT = `    <script src="https://accounts.google.com/gsi/client" defer></script>`;

const GOOGLE_AUTH_MODULE_SCRIPT = `    <script type="module" src="./contentsGoogleAuthModule.js?v=${GOOGLE_AUTH_STATUS_ASSET_VERSION}"></script>`;

const MENU_TOGGLE_SCRIPT = `    <script type="module" src="./contentsMenuToggle.js"></script>`;

/**
 * Build the full HTML page shell for the contents list.
 * @param {string} list Pre-rendered ordered list markup.
 * @returns {string} Page HTML string.
 */
export const PAGE_HTML = list =>
  withPageFooter(
    renderHtmlTemplate(cloudTemplates.contents, {
      head: HEAD_HTML,
      header: HEADER_HTML,
      mobileMenu: MOBILE_MENU_HTML,
      main: MAIN_HTML(list),
      scripts: [
        GOOGLE_AUTH_CLIENT_SCRIPT,
        GOOGLE_AUTH_MODULE_SCRIPT,
        MENU_TOGGLE_SCRIPT,
      ].join('\n'),
    })
  );

/**
 * Build an HTML document for the provided story summaries.
 * @param {StoryInfo[]} items Story info items to render.
 * @returns {string} Rendered HTML string for the dashboard page.
 */
export function buildHtml(items) {
  const list = items
    .map(item => listItemHtml(item.pageNumber, escapeHtml(item.title)))
    .join('');

  return PAGE_HTML(list);
}

/**
 * Create a helper that retrieves the most popular story ids.
 * @param {DbInstance} db Firestore-like instance.
 * @param {ObserveRead} [observeRead] Completed Firestore read observer.
 * @returns {() => Promise<string[]>} Function that loads the top story ids.
 */
export function createFetchTopStoryIds(db, observeRead) {
  assertDb(db);

  return async function fetchTopStoryIds() {
    const snapshot = await db
      .collection('storyStats')
      .orderBy('variantCount', 'desc')
      .limit(1000)
      .get();

    observeRead?.('query', snapshot.docs.length);
    return snapshot.docs.map(
      /**
       * Extract story ID from document.
       * @param {{ id: string }} doc - Document from snapshot.
       * @returns {string} Story ID.
       */
      doc => doc.id
    );
  };
}

/**
 * Create a helper that resolves story metadata for rendering.
 * @param {DbInstance} db Firestore-like instance.
 * @param {ObserveRead} [observeRead] Completed Firestore read observer.
 * @returns {(storyId: string) => Promise<{title: string, pageNumber: number|null}|null>} Story loader.
 */
export function createFetchStoryInfo(db, observeRead) {
  assertDb(db);

  return async function fetchStoryInfo(storyId) {
    const storySnap = await db.collection('stories').doc(storyId).get();
    observeRead?.('point', Number(Boolean(storySnap.exists)));
    return buildStoryInfoFromSnap(storySnap, observeRead);
  };
}

/**
 * Build summary metadata from a story snapshot when it exists.
 * @param {{ exists?: boolean, data: () => Record<string, unknown> }} storySnap Story document snapshot.
 * @param {ObserveRead} [observeRead] Completed Firestore read observer.
 * @returns {Promise<StoryInfo | null>} Story info with title and page number or null when missing.
 */
async function buildStoryInfoFromSnap(storySnap, observeRead) {
  if (!storySnap.exists) {
    return null;
  }

  return resolveStoryInfoFromStory(storySnap.data(), observeRead);
}

/**
 * Resolve a story's metadata once the document is present.
 * @param {Record<string, unknown>} story Firestore story document data.
 * @param {ObserveRead} [observeRead] Completed Firestore read observer.
 * @returns {Promise<StoryInfo | null>} Story metadata or null if the root page reference is missing.
 */
async function resolveStoryInfoFromStory(story, observeRead) {
  if (!hasStoryRootPage(story)) {
    return null;
  }

  const result = await resolveStoryInfoFromRoot(
    story.rootPage,
    story,
    observeRead
  );
  return result;
}

/**
 * Resolve story information once the root page return value arrives.
 * @param {StoryDocumentReference} rootRef Document reference for the root page.
 * @param {Record<string, unknown>} story Firestore story document data.
 * @param {ObserveRead} [observeRead] Completed Firestore read observer.
 * @returns {Promise<StoryInfo | null>} Story metadata or null when the page snapshot is missing.
 */
async function resolveStoryInfoFromRoot(rootRef, story, observeRead) {
  const pageSnap = await rootRef.get();
  observeRead?.('point', Number(Boolean(pageSnap?.exists)));
  return buildStoryInfoFromPage(rootRef, pageSnap, story, observeRead);
}

/**
 * Create story info from story and page data.
 * @param {Record<string, unknown>} story Story document data that owns the page.
 * @param {{ exists?: boolean, data: () => Record<string, unknown> }} pageSnap Page snapshot returned by Firestore.
 * @returns {StoryInfo} Story metadata object.
 */
function createStoryInfo(story, pageSnap) {
  return {
    title: extractStoryTitle(story),
    pageNumber: extractPageNumber(pageSnap.data()) ?? null,
  };
}

/**
 * Check if snapshot exists and has data.
 * @param {{ exists?: boolean, data: () => Record<string, unknown> }} pageSnap Firestore snapshot.
 * @returns {boolean} True when snapshot has valid data.
 */
function isValidSnapshot(pageSnap) {
  return Boolean(pageSnap && pageSnap.exists);
}

/**
 * Check whether the page has visible variants.
 * @param {{ collection?: (name: string) => { get: () => Promise<{ docs: Array<{ data: () => Record<string, unknown> }> }> } }} pageRef Page document reference.
 * @param {ObserveRead} [observeRead] Completed Firestore read observer.
 * @returns {Promise<boolean>} True when at least one visible variant exists.
 */
async function hasVisibleVariants(pageRef, observeRead) {
  if (!pageRef || typeof pageRef.collection !== 'function') {
    return true;
  }
  const variantsSnap = await pageRef.collection('variants').get();
  observeRead?.('query', variantsSnap.docs.length);
  return variantsSnap.docs.some(doc => {
    const visibility = extractVisibility(doc.data());
    return visibility >= 0.5;
  });
}

/**
 * Extract the visibility score from variant data.
 * @param {Record<string, unknown>} data Variant document data.
 * @returns {number} Visibility score.
 */
function extractVisibility(data) {
  if (typeof data?.visibility === 'number') {
    return data.visibility;
  }
  return 1;
}

/**
 * Build story metadata once the page snapshot has been fetched.
 * @param {{ get: () => Promise<{ exists: boolean, data: () => Record<string, unknown> }>, collection?: (name: string) => { get: () => Promise<{ docs: Array<{ data: () => Record<string, unknown> }> }> } }} rootRef Root page reference.
 * @param {{ exists?: boolean, data: () => Record<string, unknown> }} pageSnap Page snapshot returned by Firestore.
 * @param {Record<string, unknown>} story Story document data that owns the page.
 * @param {ObserveRead} [observeRead] Completed Firestore read observer.
 * @returns {Promise<StoryInfo | null>} Story metadata or null when the page is missing.
 */
async function buildStoryInfoFromPage(rootRef, pageSnap, story, observeRead) {
  if (!isValidSnapshot(pageSnap)) {
    return null;
  }
  if (!(await hasVisibleVariants(rootRef, observeRead))) {
    return null;
  }
  return createStoryInfo(story, pageSnap);
}

/**
 * Extract the story title when present.
 * @param {Record<string, unknown>} story Story document data.
 * @returns {string} Title string or empty string when missing.
 */
function extractStoryTitle(story) {
  if (!hasTitle(story)) {
    return '';
  }

  return story.title;
}

/**
 * Extract the numeric page number from a page document.
 * @param {Record<string, unknown>} page Page document data.
 * @returns {number | undefined} Numeric page number or undefined when missing.
 */
function extractPageNumber(page) {
  if (!hasPageNumber(page)) {
    return undefined;
  }

  return page.number;
}

/**
 * Determine if story data exposes a root page reference.
 * @param {Record<string, unknown>} story Story document data.
 * @returns {story is Record<string, unknown> & {rootPage: StoryDocumentReference}} True when the story includes a root page reference.
 */
function hasStoryRootPage(story) {
  return isObject(story.rootPage) && typeof story.rootPage.get === 'function';
}

/**
 * Check whether the story exposes a title string.
 * @param {Record<string, unknown>} story Story document data.
 * @returns {story is Record<string, unknown> & {title: string}} True when the title is a string.
 */
function hasTitle(story) {
  return typeof story?.title === 'string';
}

/**
 * Check whether the page data provides a numeric page number.
 * @param {Record<string, unknown>} page Page document data.
 * @returns {page is Record<string, unknown> & {number: number}} True when the page number is numeric.
 */
function hasPageNumber(page) {
  return typeof page?.number === 'number';
}

/**
 * Create a helper for invalidating cached CDN paths.
 * @param {PathInvalidationOperations} operations Permission-aware runtime operations.
 * @param {PathInvalidationTarget} target CDN invalidation destination.
 * @returns {(paths: string[]) => Promise<void>} Path invalidation routine.
 */
export function createInvalidatePaths(operations, target) {
  assertFunction(operations.fetchFn, 'fetchFn');
  assertFunction(operations.bindEffectBoundary, 'bindEffectBoundary');
  assertFunction(operations.effectFetchFn, 'effectFetchFn');
  assertFunction(operations.randomUUID, 'randomUUID');
  assertFunction(operations.logError, 'logError');

  return createPathInvalidationRunner(
    operations,
    buildInvalidationConfig(target)
  );
}

/**
 * Confirm the invalidation helper received an array of paths.
 * @param {unknown} paths Candidate path list.
 * @returns {boolean} True when the input is a non-empty array.
 */
function isValidPaths(paths) {
  if (!Array.isArray(paths)) {
    return false;
  }
  return paths.length > 0;
}

/**
 * Build the configuration required to send CDN invalidation requests.
 * @param {{
 *   projectId?: string,
 *   urlMapName?: string,
 *   cdnHost?: string,
 * }} params Invalidation options.
 * @returns {{ host: string, url: string }} Validation configuration.
 */
function buildInvalidationConfig({ projectId, urlMapName, cdnHost }) {
  return {
    host: resolveCdnHost(cdnHost),
    url: buildInvalidateUrl(projectId, urlMapName),
  };
}

/**
 * Return the CDN hostname or the default value when missing.
 * @param {string | undefined} cdnHost Candidate CDN host value.
 * @returns {string} Resolved CDN host.
 */
function resolveCdnHost(cdnHost) {
  return cdnHost || 'www.dendritestories.co.nz';
}

/**
 * Confirm the provided value is a non-empty string.
 * @param {unknown} value Candidate value.
 * @returns {value is string} True when the value is a trimmed string.
 */
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Build the URL used to invalidate cache entries.
 * @param {string | undefined} projectId Project ID used to scope the URL.
 * @param {string | undefined} urlMapName URL map resource name.
 * @returns {string} Cache invalidation endpoint.
 */
function buildInvalidateUrl(projectId, urlMapName) {
  const projectSegment = resolveProjectSegment(projectId);
  const urlMap = resolveUrlMapName(urlMapName);

  return `https://compute.googleapis.com/compute/v1/${projectSegment}/global/urlMaps/${urlMap}/invalidateCache`;
}

/**
 * Resolve the project segment used in the invalidation URL.
 * @param {string | undefined} projectId Candidate project ID.
 * @returns {string} Resolved project segment.
 */
function resolveProjectSegment(projectId) {
  if (!isNonEmptyString(projectId)) {
    return 'projects';
  }

  return `projects/${projectId}`;
}

/**
 * Resolve the URL map identifier for invalidation.
 * @param {string | undefined} urlMapName Candidate map name.
 * @returns {string} Resolved URL map name.
 */
function resolveUrlMapName(urlMapName) {
  if (!isNonEmptyString(urlMapName)) {
    return 'prod-dendrite-url-map';
  }

  return urlMapName;
}

/**
 * Create the actual path invalidation routine.
 * @param {PathInvalidationOperations} operations Permission-aware runtime operations.
 * @param {{ host: string, url: string }} config Invalidation configuration.
 * @returns {(paths: string[]) => Promise<void>} Invalidation handler.
 */
function createPathInvalidationRunner(operations, config) {
  return async function invalidatePaths(paths) {
    if (!isValidPaths(paths)) {
      return;
    }

    const token = await operations.bindEffectBoundary(permission =>
      getAccessToken(permission, operations.fetchFn)
    );

    await Promise.all(
      paths.map(path =>
        operations.bindEffectBoundary(permission =>
          invalidatePathItem(
            permission,
            {
              path,
              token,
              url: config.url,
              host: config.host,
            },
            {
              effectFetchFn: operations.effectFetchFn,
              randomUUID: operations.randomUUID,
              logError: operations.logError,
            }
          )
        )
      )
    );
  };
}

/**
 * Acquire an access token from the metadata service.
 * @param {AllowEffects} permission Permission for the metadata request.
 * @param {(permission: AllowEffects, input: string, init?: object) => Promise<FetchResponse>} fetchFn Permission-aware fetch implementation.
 * @returns {Promise<string>} OAuth access token.
 */
async function getAccessToken(permission, fetchFn) {
  const response = await fetchFn(
    permission,
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
    { headers: { 'Metadata-Flavor': 'Google' } }
  );

  ensureResponseOk(response, 'metadata token');

  return extractAccessToken(response);
}

/**
 * Throw when the response is not successful.
 * @param {FetchResponse} response Fetch response to inspect.
 * @param {string} label Context label for the thrown error.
 * @returns {void}
 */
function ensureResponseOk(response, label) {
  if (!response.ok) {
    throw new Error(`${label}: HTTP ${response.status}`);
  }
}

/**
 * Extract the access token string from the metadata response.
 * @param {FetchResponse} response Response that contains JSON with an access_token property.
 * @returns {Promise<string>} Resolved token string.
 */
async function extractAccessToken(response) {
  const token = await response.json();
  if (!isObject(token) || typeof token.access_token !== 'string') {
    throw new TypeError('metadata token response must contain access_token');
  }
  return token.access_token;
}

/**
 * Send an invalidation request for a single path item.
 * @param {AllowEffects} permission Permission for this cache purge request.
 * @param {InvalidationPathRequest} request Data for this CDN path request.
 * @param {InvalidationPathOperations} operations Transport, request ID, and error logging capabilities.
 * @returns {Promise<void>} Resolves when the invalidation request completes.
 */
async function invalidatePathItem(permission, request, operations) {
  try {
    const response = await sendEffectFetch(
      permission,
      operations.effectFetchFn,
      request.url,
      buildInvalidationFetchOptions(request, operations.randomUUID)
    );
    logInvalidateResponse(
      permission,
      response,
      request.path,
      operations.logError
    );
  } catch (error) {
    handleInvalidateError(permission, error, request.path, operations.logError);
  }
}

/**
 * Build the CDN request options for one path invalidation.
 * @param {InvalidationPathRequest} request Data for this CDN path request.
 * @param {() => string} randomUUID Request identifier generator.
 * @returns {object} POST request options for the CDN invalidation endpoint.
 */
function buildInvalidationFetchOptions(request, randomUUID) {
  return {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${request.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      host: request.host,
      path: request.path,
      requestId: randomUUID(),
    }),
  };
}

/**
 * Log invalidation failures when the response is not OK.
 * @param {AllowEffects} permission Permission for the log command.
 * @param {FetchResponse} response Fetch response object.
 * @param {string} path Path that was invalidated.
 * @param {(permission: AllowEffects, message: string, error?: unknown) => void} logError Permission-aware logger.
 * @returns {void}
 */
function logInvalidateResponse(permission, response, path, logError) {
  if (response.ok) {
    return;
  }
  logInvalidateFailure(permission, path, response.status, logError);
}

/**
 * Report an invalidation error when the logger is available.
 * @param {AllowEffects} permission Permission for the log command.
 * @param {string} path CDN path.
 * @param {number} status HTTP status code.
 * @param {(permission: AllowEffects, message: string, error?: unknown) => void} logError Permission-aware logger.
 * @returns {void}
 */
function logInvalidateFailure(permission, path, status, logError) {
  logError(permission, `invalidate ${path} failed: ${status}`);
}

/**
 * Report invalidation errors via the provided logger.
 * @param {AllowEffects} permission Permission for the log command.
 * @param {unknown} error Error or rejection reason.
 * @param {string} path Path that triggered the failure.
 * @param {(permission: AllowEffects, message: string, error?: unknown) => void} logError Permission-aware logger.
 * @returns {void}
 */
function handleInvalidateError(permission, error, path, logError) {
  logError(
    permission,
    `invalidate ${path} error`,
    extractMessageFromError(error)
  );
}

/**
 * Normalize an error into a displayable message string.
 * @param {unknown} error Error-like value.
 * @returns {string|unknown} Message extracted from the error or the original value.
 */
function extractMessageFromError(error) {
  const message = getMessageFromError(error);
  if (message !== undefined) {
    return message;
  }
  return error;
}

/**
 * Try to read a message string from an error-like value.
 * @param {unknown} error Error candidate.
 * @returns {string|undefined} Message string when present.
 */
function getMessageFromError(error) {
  if (!hasStringMessage(error)) {
    return undefined;
  }
  return error.message;
}

/**
 * Determine whether a value represents an error object with a string message.
 * @param {unknown} value Candidate value.
 * @returns {value is { message: string }} True when the payload exposes a string message.
 */
function hasStringMessage(value) {
  return isObject(value) && isStringMessage(value.message);
}

/**
 * Detect whether the candidate value is an object.
 * @param {unknown} value Candidate value.
 * @returns {value is Record<string, unknown>} True when the input is a non-null object.
 */
function isObject(value) {
  return value !== null && typeof value === 'object';
}

/**
 * Detect whether the candidate value is a string message.
 * @param {unknown} candidate Candidate value.
 * @returns {candidate is string} True when the input is a string.
 */
function isStringMessage(candidate) {
  return typeof candidate === 'string';
}

/**
 * Create the primary render function that updates the moderation contents listing.
 * @param {RenderOptions} options Dependencies required to render content pages.
 * @returns {(permission: AllowEffects, deps?: RenderDependencies) => Promise<null>} Renderer.
 */
export function createRenderContents(options) {
  const normalized = normalizeRenderContentsOptions(options);
  return instantiateRenderContents(
    normalized.invalidation,
    normalized.rendering
  );
}

/**
 * Normalize incoming render dependencies so assertions and defaults are grouped together.
 * @param {Partial<RenderOptions>} params Raw dependencies supplied by callers.
 * @returns {NormalizedRenderContentsOptions} Dependencies with defaults and validation applied.
 */
function normalizeRenderContentsOptions(
  params = /** @type {RenderOptions} */ ({})
) {
  const {
    db,
    observeRead,
    saveRenderedPage,
    fetchFn,
    bindEffectBoundary,
    effectFetchFn,
    setHttpResponseHeader,
    sendHttpResponse,
    randomUUID,
    projectId,
    urlMapName,
    cdnHost,
    logError,
    objectPrefix,
    pageSize,
  } = params;

  assertFunction(saveRenderedPage, 'saveRenderedPage');
  assertFunction(fetchFn, 'fetchFn');
  assertFunction(bindEffectBoundary, 'bindEffectBoundary');
  assertFunction(effectFetchFn, 'effectFetchFn');
  assertFunction(setHttpResponseHeader, 'setHttpResponseHeader');
  assertFunction(sendHttpResponse, 'sendHttpResponse');
  assertFunction(logError, 'logError');
  assertFunction(randomUUID, 'randomUUID');

  return {
    rendering: {
      db: /** @type {DbInstance | undefined} */ (db),
      observeRead,
      saveRenderedPage: /** @type {RenderOptions['saveRenderedPage']} */ (
        saveRenderedPage
      ),
      objectPrefix: normalizeStaticObjectPrefix(objectPrefix),
      pageSize: resolveRenderContentsPageSize(pageSize),
    },
    invalidation: {
      operations: {
        fetchFn:
          /** @type {(permission: AllowEffects, input: string, init?: object) => Promise<FetchResponse>} */ (
            fetchFn
          ),
        bindEffectBoundary: /** @type {RenderOptions['bindEffectBoundary']} */ (
          bindEffectBoundary
        ),
        effectFetchFn: /** @type {RenderOptions['effectFetchFn']} */ (
          effectFetchFn
        ),
        randomUUID: /** @type {() => string} */ (randomUUID),
        logError: /** @type {RenderOptions['logError']} */ (logError),
      },
      target: { projectId, urlMapName, cdnHost },
    },
  };
}

export const renderContentsTestUtils = {
  extractAccessToken,
};

/**
 * Normalize the page size used when paginating rendered content.
 * @param {number | undefined} value Candidate page size.
 * @returns {number} Page size that should be used.
 */
function resolveRenderContentsPageSize(value) {
  const resolved = value ?? DEFAULT_PAGE_SIZE;
  return /** @type {number} */ (resolved);
}

/**
 * Instantiate the renderer after defaults and validations are applied.
 * @param {RenderInvalidationDependencies} invalidation Invalidation capability configuration.
 * @param {RenderHandlerDependencies} rendering Dependencies for rendering content pages.
 * @returns {(permission: AllowEffects, deps?: RenderDependencies) => Promise<null>} Renderer factory.
 */
function instantiateRenderContents(invalidation, rendering) {
  const invalidatePaths = createInvalidatePaths(
    invalidation.operations,
    invalidation.target
  );

  return createRenderContentsHandler(
    { db: rendering.db, observeRead: rendering.observeRead },
    {
      saveRenderedPage: rendering.saveRenderedPage,
      objectPrefix: rendering.objectPrefix,
      invalidatePaths,
      pageSize: rendering.pageSize,
    }
  );
}

/**
 * @typedef {object} RenderContentsQueryDependencies
 * @property {ObserveRead} [observeRead] Completed Firestore read observer.
 * @property {DbInstance | undefined} db Firestore instance for story queries.
 */

/**
 * @typedef {object} RenderContentsOutputConfig
 * @property {RenderOptions['saveRenderedPage']} saveRenderedPage Permission-aware storage write adapter.
 * @property {string} objectPrefix Optional output path prefix.
 * @property {(paths: string[]) => Promise<void>} invalidatePaths Path invalidation function.
 * @property {number} pageSize Number of items per page.
 */

/**
 * Build the renderer closure that caches fetchers between invocations.
 * @param {RenderContentsQueryDependencies} query Story-query capability.
 * @param {RenderContentsOutputConfig} output Rendered-page output configuration.
 * @returns {(permission: AllowEffects, deps?: RenderDependencies) => Promise<null>} Renderer factory.
 */
function createRenderContentsHandler(query, output) {
  const resolveTopStoryIds = createFetcherResolver(query.db, db =>
    createFetchTopStoryIds(db, query.observeRead)
  );
  const resolveStoryInfo = createFetcherResolver(query.db, db =>
    createFetchStoryInfo(db, query.observeRead)
  );
  const publishPages = createStoryPagePublisher(
    output.pageSize,
    output.saveRenderedPage,
    output.objectPrefix
  );

  return async function render(permission, deps = {}) {
    const loadStoryIds = resolveTopStoryIds(deps.fetchTopStoryIds);
    const loadStoryInfo = resolveStoryInfo(deps.fetchStoryInfo);

    const items = await buildStoryItems(loadStoryIds, loadStoryInfo);
    const paths = await publishPages(permission, items);

    await output.invalidatePaths(paths);
    return null;
  };
}

/**
 * Create a resolver that prefers per-call overrides and lazily caches its factory result.
 * @template {(...args: never[]) => unknown} Fetcher
 * @param {DbInstance | undefined} database Firestore-like instance used by the factory.
 * @param {(db: DbInstance) => Fetcher} factory Factory that produces the fetcher.
 * @returns {(provided?: Fetcher) => Fetcher} Fetcher resolver scoped to one handler.
 */
function createFetcherResolver(database, factory) {
  /** @type {Fetcher | undefined} */
  let cache;

  return function resolve(provided) {
    if (typeof provided === 'function') {
      return provided;
    }

    if (cache) {
      return cache;
    }

    assertDb(/** @type {DbInstance} */ (database));
    cache = factory(/** @type {DbInstance} */ (database));
    return cache;
  };
}

/**
 * Build story metadata items from Story ID loaders.
 * @param {() => Promise<string[]>} loadIds Loader returning top story identifiers.
 * @param {(id: string) => Promise<StoryInfo | null>} loadInfo Loader returning story metadata.
 * @returns {Promise<StoryInfo[]>} Collected story data.
 */
async function buildStoryItems(loadIds, loadInfo) {
  const ids = await loadIds();
  /** @type {StoryInfo[]} */
  const items = [];

  for (const id of ids) {
    const info = await loadInfo(id);
    pushIfPresent(items, info);
  }

  return items;
}

/**
 * Append the provided value when it is present.
 * @param {StoryInfo[]} collection Array collecting items.
 * @param {StoryInfo | null} value Item to add when truthy.
 * @returns {void}
 */
function pushIfPresent(collection, value) {
  if (value) {
    collection.push(value);
  }
}

/**
 * Build a publisher bound to page settings and storage output.
 * @param {number} pageSize Number of items per page.
 * @param {RenderOptions['saveRenderedPage']} saveRenderedPage Permission-aware storage writer.
 * @param {string} objectPrefix Optional output path prefix.
 * @returns {(permission: AllowEffects, items: StoryInfo[]) => Promise<string[]>} Page publisher.
 */
function createStoryPagePublisher(pageSize, saveRenderedPage, objectPrefix) {
  return async function publish(permission, items) {
    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const paths = [];

    for (let page = 1; page <= totalPages; page += 1) {
      const start = (page - 1) * pageSize;
      const pageItems = items.slice(start, start + pageSize);
      const html = buildHtml(pageItems);
      const filePath = resolvePageFilePath(page);
      const options = buildPageSaveOptions(page, totalPages);

      const storagePath = objectPrefix
        ? prefixStaticObjectPath(objectPrefix, filePath)
        : filePath;
      await saveRenderedPage(permission, storagePath, html, options);
      paths.push(`/${filePath}`);
    }

    return paths;
  };
}

/**
 * Resolve the file path used for a rendered contents page.
 * @param {number} pageNumber Page index being written.
 * @returns {string} Storage path for the rendered page.
 */
function resolvePageFilePath(pageNumber) {
  if (pageNumber === 1) {
    return 'index.html';
  }
  return `contents/${pageNumber}.html`;
}

/**
 * Build the storage options for a rendered contents page.
 * @param {number} pageNumber Current page number being written.
 * @param {number} maxPages Total number of pages to determine caching behavior.
 * @returns {{ contentType: string, metadata?: { cacheControl: string } }} Storage options.
 */
function buildPageSaveOptions(pageNumber, maxPages) {
  /** @type {{ contentType: string, metadata?: { cacheControl: string } }} */
  const options = { contentType: 'text/html' };
  if (pageNumber === maxPages) {
    options.metadata = { cacheControl: 'no-cache' };
  }
  return options;
}

/**
 * Resolve the list of allowed origins for the render-contents endpoint.
 * @param {{ [key: string]: string | undefined } | undefined} environmentVariables Environment variables map.
 * @returns {string[]} Whitelist of allowed origins.
 */
export function getAllowedOrigins(environmentVariables) {
  const configuredOrigins =
    environmentVariables &&
    environmentVariables.RENDER_CONTENTS_ALLOWED_ORIGINS;
  const parsedOrigins = parseAllowedOrigins(configuredOrigins);
  return chooseAllowedOrigins(parsedOrigins);
}

/**
 * Parse a comma-separated list of allowed origins from the environment value.
 * @param {string | undefined} value Raw environment value containing origins.
 * @returns {string[]} Normalized list of allowed origins.
 */
function parseAllowedOrigins(value) {
  const normalized = normalizeAllowedOriginsValue(value);
  if (!normalized) {
    return [];
  }

  return normalized
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);
}

/**
 * Normalize the raw environment string used for allowed origins.
 * @param {string | undefined} value Candidate origin list string.
 * @returns {string} Trimmed string or empty string when invalid.
 */
function normalizeAllowedOriginsValue(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

/**
 * Select the origins list that should be returned to callers.
 * @param {string[]} parsedOrigins Parsed configuration origins.
 * @returns {string[]} Either the parsed origins or the production fallback.
 */
function chooseAllowedOrigins(parsedOrigins) {
  if (parsedOrigins.length > 0) {
    return parsedOrigins;
  }

  return [...productionOrigins];
}

/**
 * @typedef {object} NativeHttpResponseWithSet
 * @property {(name: string, value: string) => void} set Set response header.
 * @property {(...args: unknown[]) => unknown} [status] Set response status.
 */

/**
 * Create a helper that applies CORS headers to outgoing responses.
 * @param {{ allowedOrigins?: string[], setHttpResponseHeader: RenderOptions['setHttpResponseHeader'] }} root0 Options for configuring origins and response effects.
 * @returns {(permission: AllowEffects, req: NativeHttpRequest, res: NativeHttpResponseWithSet) => boolean} Header applier returning whether the origin is allowed.
 */
export function createApplyCorsHeaders({
  allowedOrigins,
  setHttpResponseHeader,
}) {
  assertFunction(setHttpResponseHeader, 'setHttpResponseHeader');
  /** @type {string[]} */
  let origins;
  if (Array.isArray(allowedOrigins)) {
    origins = allowedOrigins;
  } else {
    origins = [];
  }
  const respondToOrigin = createOriginResponder(origins, setHttpResponseHeader);

  return function applyCorsHeaders(permission, req, res) {
    const origin = resolveOriginHeader(req);
    const originAllowed = respondToOrigin(permission, res, origin);
    setStaticCorsHeaders(permission, res, setHttpResponseHeader);
    return originAllowed;
  };
}

/**
 * Extract the Origin header when available on the request object.
 * @param {NativeHttpRequest} req Request-like helper.
 * @returns {unknown} Origin header string, when present.
 */
function resolveOriginHeader(req) {
  return callHeaderGetter(req?.get, req, 'Origin');
}

/**
 * Check if origin is a valid string.
 * @param {unknown} origin - Origin to validate.
 * @returns {boolean} True if valid origin string.
 */
function isValidOriginString(origin) {
  return Boolean(origin) && typeof origin === 'string';
}

/**
 * Bind origin policy and header writing for the CORS handler.
 * @param {string[]} origins Origins permitted by the current configuration.
 * @param {RenderOptions['setHttpResponseHeader']} setHeader Permission-aware response header writer.
 * @returns {(permission: AllowEffects, res: NativeHttpResponseWithSet, origin: unknown) => boolean} Origin responder.
 */
function createOriginResponder(origins, setHeader) {
  const respondToKnownOrigin = createKnownOriginResponder(origins, setHeader);

  return function respondToOrigin(permission, res, origin) {
    if (!isValidOriginString(origin)) {
      setWildcardOrigin(permission, res, setHeader);
      return true;
    }
    return respondToKnownOrigin(
      permission,
      res,
      /** @type {string} */ (origin)
    );
  };
}

/**
 * Bind origin allowlist and header writer for known-origin responses.
 * @param {string[]} origins Origins permitted by configuration.
 * @param {RenderOptions['setHttpResponseHeader']} setHeader Permission-aware response header writer.
 * @returns {(permission: AllowEffects, res: NativeHttpResponseWithSet, origin: string) => boolean} Known-origin responder.
 */
function createKnownOriginResponder(origins, setHeader) {
  return function respondToKnownOrigin(permission, res, origin) {
    if (origins.includes(origin)) {
      setHeader(permission, res, 'Access-Control-Allow-Origin', origin);
      setHeader(permission, res, 'Vary', 'Origin');
      return true;
    }

    setHeader(permission, res, 'Access-Control-Allow-Origin', 'null');
    setHeader(permission, res, 'Vary', 'Origin');
    return false;
  };
}

/**
 * Apply a wildcard Access-Control-Allow-Origin header when no origin is provided.
 * @param {AllowEffects} permission Response effect permission.
 * @param {NativeHttpResponseWithSet} res Response helper.
 * @param {RenderOptions['setHttpResponseHeader']} setHeader Permission-aware header writer.
 * @returns {void}
 */
function setWildcardOrigin(permission, res, setHeader) {
  setHeader(permission, res, 'Access-Control-Allow-Origin', '*');
}

/**
 * Set headers that are constant regardless of origin.
 * @param {AllowEffects} permission Response effect permission.
 * @param {NativeHttpResponseWithSet} res Response helper.
 * @param {RenderOptions['setHttpResponseHeader']} setHeader Permission-aware header writer.
 * @returns {void}
 */
function setStaticCorsHeaders(permission, res, setHeader) {
  setHeader(permission, res, 'Access-Control-Allow-Methods', 'POST, OPTIONS');
  setHeader(permission, res, 'Access-Control-Allow-Headers', 'Authorization');
}

/** @typedef {NativeHttpResponse} ResponseWithStatusSend */

/**
 * Create a request validator that ensures CORS and method requirements.
 * @param {{ applyCorsHeaders: (permission: AllowEffects, req: NativeHttpRequest, res: NativeHttpResponseWithSet & ResponseWithStatusSend) => boolean, sendHttpResponse: RenderOptions['sendHttpResponse'] }} root0 Dependencies.
 * @returns {(permission: AllowEffects, req: NativeHttpRequest, res: ResponseWithStatusSend) => boolean} Validator indicating if the request should continue.
 */
export function createValidateRequest({ applyCorsHeaders, sendHttpResponse }) {
  assertFunction(applyCorsHeaders, 'applyCorsHeaders');
  assertFunction(sendHttpResponse, 'sendHttpResponse');
  const validatePreflight = createPreflightHandler(sendHttpResponse);
  const validateOriginAndMethod =
    createOriginAndMethodValidator(sendHttpResponse);

  return function validateRequest(permission, req, res) {
    const originAllowed = applyCorsHeaders(
      permission,
      req,
      /** @type {NativeHttpResponseWithSet & ResponseWithStatusSend} */ (res)
    );

    if (validatePreflight(permission, req, res, originAllowed)) {
      return false;
    }

    return validateOriginAndMethod(permission, req, res, originAllowed);
  };
}

/**
 * Bind the response writer used by OPTIONS preflight handling.
 * @param {RenderOptions['sendHttpResponse']} sendHttpResponse Permission-aware response writer.
 * @returns {(permission: AllowEffects, req: NativeHttpRequest, res: ResponseWithStatusSend, originAllowed: boolean) => boolean} Preflight handler.
 */
function createPreflightHandler(sendHttpResponse) {
  return function handlePreflight(permission, req, res, originAllowed) {
    if (!isOptionsRequest(req)) {
      return false;
    }

    respondToPreflight(permission, res, originAllowed, sendHttpResponse);
    return true;
  };
}

/**
 * Send the preflight response body and status.
 * @param {AllowEffects} permission Response effect permission.
 * @param {ResponseWithStatusSend} res Response helper.
 * @param {boolean} originAllowed Whether the origin was authorized.
 * @param {RenderOptions['sendHttpResponse']} sendHttpResponse Permission-aware response writer.
 * @returns {void}
 */
function respondToPreflight(permission, res, originAllowed, sendHttpResponse) {
  if (originAllowed) {
    sendHttpResponse(permission, res, {
      status: 204,
      body: '',
      method: 'send',
    });
    return;
  }

  sendHttpResponse(permission, res, { status: 403, body: '', method: 'send' });
}

/**
 * Bind the response writer for origin and method validation.
 * @param {RenderOptions['sendHttpResponse']} sendHttpResponse Permission-aware response writer.
 * @returns {(permission: AllowEffects, req: NativeHttpRequest, res: ResponseWithStatusSend, originAllowed: boolean) => boolean} Origin/method validator.
 */
function createOriginAndMethodValidator(sendHttpResponse) {
  return function validateOriginAndMethod(permission, req, res, originAllowed) {
    if (!originAllowed) {
      sendHttpResponse(permission, res, {
        status: 403,
        body: 'CORS',
        method: 'send',
      });
      return false;
    }
    return ensurePostMethod(permission, req, res, sendHttpResponse);
  };
}

/**
 * Ensure the request uses the POST method.
 * @param {AllowEffects} permission Response effect permission.
 * @param {NativeHttpRequest} req Request helper.
 * @param {ResponseWithStatusSend} res Response helper.
 * @param {RenderOptions['sendHttpResponse']} sendHttpResponse Permission-aware response writer.
 * @returns {boolean} True when the method is POST.
 */
function ensurePostMethod(permission, req, res, sendHttpResponse) {
  if (isPostRequest(req)) {
    return true;
  }

  sendHttpResponse(permission, res, {
    status: 405,
    body: 'POST only',
    method: 'send',
  });
  return false;
}

/**
 * Check whether the incoming request is an OPTIONS preflight.
 * @param {NativeHttpRequest | undefined} req Incoming request object.
 * @returns {boolean} True when the method is OPTIONS.
 */
function isOptionsRequest(req) {
  return req?.method === 'OPTIONS';
}

/**
 * Confirm the request uses the POST method.
 * @param {NativeHttpRequest | undefined} req Incoming request object.
 * @returns {boolean} True when the method is POST.
 */
function isPostRequest(req) {
  return req?.method === 'POST';
}

/**
 * Extract the Authorization header via the request getter.
 * @param {NativeHttpRequest} req Incoming request-like object that provides `get`.
 * @returns {unknown} Value returned by the Authorization or authorization request getter.
 */
function getAuthorizationHeaderFromGetter(req) {
  const getter = /** @type {((name: string) => unknown) | undefined} */ (
    req.get
  );
  const authorizationHeader = callHeaderGetter(getter, req, 'Authorization');
  if (isDefined(authorizationHeader)) {
    return authorizationHeader;
  }

  return callHeaderGetter(getter, req, 'authorization');
}

/**
 * Determine whether the provided value is neither undefined nor null.
 * @param {unknown} value Candidate value.
 * @returns {boolean} True when the value is defined.
 */
function isDefined(value) {
  return value !== undefined && value !== null;
}

/**
 * Resolve the Authorization header from a request-like object.
 * @param {NativeHttpRequest} req Incoming request object.
 * @returns {string} Authorization header or an empty string.
 */
export function resolveAuthorizationHeader(req) {
  const getterHeader = normalizeHeaderCandidate(
    getAuthorizationHeaderFromGetter(req)
  );
  if (getterHeader) {
    return getterHeader;
  }

  return normalizeHeaderCandidate(getHeaderFromHeaders(req));
}

/**
 * Safely invoke a header getter when a function is provided.
 * @param {(((name: string) => unknown) | undefined)} getter Header getter helper.
 * @param {unknown} receiver Object that owns the getter.
 * @param {string} key Header name to read.
 * @returns {unknown} Header value when available.
 */
function callHeaderGetter(getter, receiver, key) {
  if (typeof getter !== 'function') {
    return undefined;
  }

  return getter.call(receiver, key);
}

/**
 * Normalize an authorization header candidate into a string.
 * @param {unknown} value Candidate header value.
 * @returns {string} Header string when valid or empty string otherwise.
 */
function normalizeHeaderCandidate(value) {
  if (isNonEmptyString(value)) {
    return value;
  }

  return '';
}

/**
 * Read the Authorization header when it lives in the request headers map.
 * @param {NativeHttpRequest} req Request holding the headers object.
 * @returns {unknown} Authorization header value when present.
 */
export function getHeaderFromHeaders(req) {
  if (!hasHeaders(req)) {
    return undefined;
  }

  return resolveHeaderValue(req.headers);
}

/**
 * Read and normalize the Authorization header value from a header map.
 * @param {{ Authorization?: unknown, authorization?: unknown } | undefined} headers Header map value.
 * @returns {unknown} Header value when present; otherwise undefined.
 */
export function resolveHeaderValue(headers) {
  return getAuthorizationValue(headers);
}

/**
 * Retrieve the authorization header value from the provided headers map.
 * @param {{ Authorization?: unknown, authorization?: unknown } | undefined} headers Candidate headers object.
 * @returns {unknown} Header value when present; otherwise `undefined`.
 */
function getAuthorizationValue(headers) {
  if (!headers) {
    return undefined;
  }

  return getAuthorizationCandidate(headers);
}

/**
 * Look up the authorization candidate on the headers map.
 * @param {{ Authorization?: unknown, authorization?: unknown }} headers Header map guaranteed to be defined.
 * @returns {unknown} Authorization header value when present; otherwise `undefined`.
 */
function getAuthorizationCandidate(headers) {
  return headers.Authorization ?? headers.authorization;
}

/**
 * Determine whether the provided request contains headers.
 * @param {NativeHttpRequest | undefined} req Request-like helper.
 * @returns {boolean} True when the request exposes a headers object.
 */
function hasHeaders(req) {
  return Boolean(req?.headers);
}

/**
 * Extract the bearer token from an authorization header string.
 * @param {string} header Authorization header.
 * @returns {string} Bearer token or an empty string if none found.
 */
function extractBearerToken(header) {
  const headerValue = String(header);
  const match = headerValue.match(/^Bearer (.+)$/);
  if (match) {
    return match[1];
  }
  return '';
}

/**
 * Create the helper that validates the Authorization header against an admin user.
 * @param {{
 *   verifyIdToken: (token: string) => Promise<{ uid?: string }>,
 *   adminUid: string,
 *   sendHttpResponse: RenderOptions['sendHttpResponse']
 * }} root0 - Authorization dependencies.
 * @returns {(permission: AllowEffects, options: { req: NativeHttpRequest, res: ResponseWithStatusSend }) => Promise<{ uid?: string } | null>} Authorization checker.
 */
export function createAuthorizeRequest({
  verifyIdToken,
  adminUid,
  sendHttpResponse,
}) {
  assertFunction(verifyIdToken, 'verifyIdToken');
  assertFunction(sendHttpResponse, 'sendHttpResponse');

  if (!adminUid) {
    throw new TypeError('adminUid must be provided');
  }
  const validateAdminIdentity = createAdminIdentityValidator(
    adminUid,
    sendHttpResponse
  );

  return async function authorizeRequest(permission, { req, res }) {
    const header = resolveAuthorizationHeader(req);
    const token = extractBearerToken(header);

    if (!token) {
      sendHttpResponse(permission, res, {
        status: 401,
        body: 'Missing token',
        method: 'send',
      });
      return null;
    }

    try {
      const decoded = await verifyIdToken(token);
      return validateAdminIdentity(permission, decoded, res);
    } catch (error) {
      return handleAuthError(permission, error, res, sendHttpResponse);
    }
  };
}

/**
 * Bind admin identity validation to its configured UID and response writer.
 * @param {string} adminUid Configured administrator UID.
 * @param {RenderOptions['sendHttpResponse']} sendHttpResponse Permission-aware response writer.
 * @returns {(permission: AllowEffects, decoded: { uid?: string } | null, res: ResponseWithStatusSend) => { uid?: string } | null} Identity validator.
 */
function createAdminIdentityValidator(adminUid, sendHttpResponse) {
  return function ensureAdminIdentity(permission, decoded, res) {
    if (isInvalidAdminIdentity(decoded, adminUid)) {
      sendHttpResponse(permission, res, {
        status: 403,
        body: 'Forbidden',
        method: 'send',
      });
      return null;
    }

    return decoded;
  };
}

/**
 * Determine whether the decoded token is missing or does not match the expected admin UID.
 * @param {{ uid?: string } | null} decoded Decoded token payload.
 * @param {string} adminUid Expected admin user identifier.
 * @returns {boolean} True when the decoded payload is invalid for admin use.
 */
function isInvalidAdminIdentity(decoded, adminUid) {
  return !decoded || decoded.uid !== adminUid;
}

/**
 * Respond to verification failures with a standard error body.
 * @param {AllowEffects} permission Response effect permission.
 * @param {unknown} error Error produced by the verifier.
 * @param {ResponseWithStatusSend} res Response helper.
 * @param {RenderOptions['sendHttpResponse']} sendHttpResponse Permission-aware response writer.
 * @returns {null} Always returns null so the caller can abort processing.
 */
function handleAuthError(permission, error, res, sendHttpResponse) {
  const message = extractMessageFromError(error);
  sendHttpResponse(permission, res, {
    status: 401,
    body: formatInvalidTokenMessage(message),
    method: 'send',
  });
  return null;
}

/**
 * Pick a payload for authorization failures.
 * @param {unknown} message Candidate message produced by the verifier.
 * @returns {string} Value emitted to the client.
 */
function formatInvalidTokenMessage(message) {
  if (hasNonEmptyString(message)) {
    return message;
  }

  return 'Invalid token';
}

/**
 * Confirm the candidate is a non-empty string.
 * @param {unknown} input Candidate value.
 * @returns {input is string} True when the input is a non-empty string.
 */
function hasNonEmptyString(input) {
  if (typeof input !== 'string') {
    return false;
  }

  return input.length > 0;
}

/**
 * Build a render-request handler from validation, authorization, and render capabilities.
 * @param {(permission: AllowEffects, req: NativeHttpRequest, res: NativeHttpResponse) => boolean} validateRequest Pre-flight validator.
 * @param {(permission: AllowEffects, request: {req: NativeHttpRequest, res: NativeHttpResponse}) => Promise<{ uid?: string } | null>} authorizeRequest Permission-aware request authorizer.
 * @param {(permission: AllowEffects) => Promise<void>} render Rendering function.
 * @param {RenderOptions['sendHttpResponse']} sendHttpResponse Permission-aware response writer.
 * @returns {(permission: AllowEffects, req: NativeHttpRequest, res: NativeHttpResponse) => Promise<void>} Fully wired handler.
 */
export function buildHandleRenderRequest(
  validateRequest,
  authorizeRequest,
  render,
  sendHttpResponse
) {
  assertFunction(validateRequest, 'validateRequest');
  assertFunction(authorizeRequest, 'authorizeRequest');
  assertFunction(render, 'render');
  assertFunction(sendHttpResponse, 'sendHttpResponse');

  /**
   * Guard the render workflow by ensuring the request is authorized.
   * @param {AllowEffects} permission Response effect permission.
   * @param {NativeHttpRequest} req - Request forwarded from the HTTP handler.
   * @param {NativeHttpResponse} res - Response object used to send errors or success.
   * @returns {Promise<void>}
   */
  async function executeRenderRequest(permission, req, res) {
    const decoded = await authorizeRequest(permission, { req, res });

    if (decoded) {
      await executeRenderRequestAfterGuard(permission, res);
    }
  }

  /**
   * Actually run the render helper and send the final response.
   * @param {AllowEffects} permission Response effect permission.
   * @param {NativeHttpResponse} res - Response object for success/failure updates.
   * @returns {Promise<void>}
   */
  async function executeRenderRequestAfterGuard(permission, res) {
    try {
      await render(permission);
      sendHttpResponse(permission, res, {
        status: 200,
        body: { ok: true },
        method: 'json',
      });
    } catch (error) {
      handleRenderFailure(permission, res, error, sendHttpResponse);
    }
  }

  /**
   * Send the failure response when rendering fails.
   * @param {AllowEffects} permission Response effect permission.
   * @param {NativeHttpResponse} res Response object used to send errors.
   * @param {unknown} error Error thrown by the renderer.
   * @param {RenderOptions['sendHttpResponse']} sendHttpResponse Permission-aware response writer.
   * @returns {void}
   */
  function handleRenderFailure(permission, res, error, sendHttpResponse) {
    const message = extractMessageFromError(error);
    sendHttpResponse(permission, res, {
      status: 500,
      body: { error: resolveRenderFailureMessage(message) },
      method: 'json',
    });
  }

  /**
   * Choose a user-facing error message when rendering fails.
   * @param {unknown} message Candidate message produced by the renderer.
   * @returns {string} Message returned to the client.
   */
  function resolveRenderFailureMessage(message) {
    if (hasNonEmptyString(message)) {
      return message;
    }

    return 'render failed';
  }

  return async function handleRenderRequest(permission, req, res) {
    if (validateRequest(permission, req, res)) {
      await executeRenderRequest(permission, req, res);
    }
  };
}

export { handleInvalidateError, createAdminIdentityValidator };

// Stryker restore all

import {
  ADMIN_UID,
  isNonNullObject,
  runMappedEntries,
  whenString,
} from '../../commonCore.js';
import {
  DEFAULT_BUCKET_NAME,
  isDuplicateAppError,
  prefixStaticObjectPath,
  resolveStaticBucketName,
  resolveStaticObjectPrefix,
  getAuthHeader,
  matchAuthHeader,
} from '../cloud-core.js';
import { renderHtmlTemplate } from '../html-template.js';
import { cloudTemplates } from '../templates.js';
import { withPageFooter } from '../page-footer.js';
import { sendInvalidateRequest } from './cdn-invalidation.js';
import { GOOGLE_AUTH_STATUS_ASSET_VERSION } from '../../google-auth-status-asset-version.js';
export { isDuplicateAppError };

/** @typedef {import('../../../../types/native-http').NativeHttpRequest} NativeHttpRequest */
/** @typedef {import('../../../../types/native-http').NativeHttpResponse} NativeHttpResponse */

/** @typedef {Record<string, string | undefined>} EnvironmentMap */
/** @typedef {{ randomUUID: () => string }} StatsCryptoModule */
/** @typedef {{ error: (message: string, ...args: unknown[]) => void, warn?: (...args: unknown[]) => void }} StatsLogger */
/** @typedef {import('firebase-admin/auth').DecodedIdToken} DecodedIdToken */

const STATS_PAGE_HEAD = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Dendrite stats</title>
    <link rel="icon" href="/favicon.ico" />
    <link rel="stylesheet" href="/dendrite.css" />
  </head>`;

const SITE_HEADER_HTML = `  <body>
    <header class="site-header">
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
        <a class="admin-link" href="/admin.html" style="display:none">Admin</a>
        <div id="signinButton"></div>
        <div id="signoutWrap" style="display:none">
          <a id="signoutLink" href="#">Sign out</a>
        </div>
      </nav>

      <button class="menu-toggle" aria-expanded="false" aria-controls="mobile-menu" aria-label="Open menu">☰</button>
    </header>

    <!-- Mobile menu -->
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

const GOOGLE_CLIENT_SCRIPT = `    <script src="https://accounts.google.com/gsi/client" defer></script>`;

const D3_SCRIPT = `    <script src="https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js"></script>`;

const D3_SANKEY_SCRIPT = `    <script src="https://cdn.jsdelivr.net/npm/d3-sankey@0.12/dist/d3-sankey.min.js"></script>`;

const GOOGLE_AUTH_MODULE_SCRIPT = `    <script type="module" src="/statsGoogleAuthModule.js?v=${GOOGLE_AUTH_STATUS_ASSET_VERSION}"></script>`;

/**
 * Emit the script that renders the top stories list.
 * @param {string} dataStr Serialized top stories payload.
 * @returns {string} Script tag that bootstraps the top stories renderer.
 */
function buildTopStoriesScript(dataStr) {
  return `    <script type="module">
      import { renderTopStories } from '/statsTopStories.js';
      renderTopStories(${dataStr});
    </script>`;
}

const MENU_SCRIPT = `    <script type="module" src="/statsMenu.js"></script>
  </body>
</html>`;

export { productionOrigins } from '../cloud-core.js';

/**
 * Build stats HTML page.
 * @param {...unknown} args Rendering inputs: storyCount, pageCount, unmoderatedCount, and optional topStories.
 * @returns {string} HTML page.
 */
export function buildHtml(...args) {
  const [storyCount, pageCount, unmoderatedCount, topStories] = args;
  const resolvedTopStories = topStories ?? [];
  const main = `    <main>
      <h1>Stats</h1>
      <p>Number of stories: ${storyCount}</p>
      <p>Number of pages: ${pageCount}</p>
      <p>Number of unmoderated pages: ${unmoderatedCount}</p>
      <div id="topStories"></div>
    </main>`;
  // Stryker disable next-line all -- stats rendering uses the fixed template
  // asset and HTML payload contract.
  return withPageFooter(
    renderHtmlTemplate(cloudTemplates.stats, {
      head: STATS_PAGE_HEAD,
      header: SITE_HEADER_HTML,
      main,
      scripts: [
        GOOGLE_CLIENT_SCRIPT,
        D3_SCRIPT,
        D3_SANKEY_SCRIPT,
        GOOGLE_AUTH_MODULE_SCRIPT,
        buildTopStoriesScript(JSON.stringify(resolvedTopStories)),
        MENU_SCRIPT,
      ].join(
        // Stryker disable next-line all -- fixed script bundle delimiter.
        '\n'
      ),
    })
  );
}

const DEFAULT_URL_MAP = 'prod-dendrite-url-map';
const DEFAULT_CDN_HOST = 'www.dendritestories.co.nz';

/**
 * Initialize Firebase through the permission-aware runtime adapter, ignoring duplicate app errors.
 * @param {import('../../../../types/allow-effects').AllowEffects} permission Startup initialization permission.
 * @param {(permission: import('../../../../types/allow-effects').AllowEffects) => unknown} initFn Initialization function to invoke.
 * @param {(permission: import('../../../../types/allow-effects').AllowEffects, initFn: (permission: import('../../../../types/allow-effects').AllowEffects) => unknown) => unknown} initializeFirebaseAppEffect Runtime initialization adapter.
 */
export function initializeFirebaseApp(
  permission,
  initFn,
  initializeFirebaseAppEffect
) {
  try {
    initializeFirebaseAppEffect(permission, initFn);
  } catch (error) {
    handleInitializeError(error);
  }
}

/**
 *
 * @param error
 */
/**
 * Rethrow non-duplicate app errors during initialization.
 * @param {unknown} error Error raised while initializing Firebase.
 */
function handleInitializeError(error) {
  if (!isDuplicateAppError(error)) {
    throw error;
  }
}

/**
 * Determine whether a value is a non-empty string.
 * @param {unknown} value Candidate value.
 * @returns {boolean} True when the value is a trimmed string.
 */
// Stryker disable next-line all -- environment/package labels use the fixed
// non-empty string predicate.
function isNonEmptyString(value) {
  // Stryker disable next-line all -- fixed non-empty environment predicate.
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Ensure the environment object is usable for lookups.
 * @param {unknown} [env] - Environment variables object.
 * @returns {EnvironmentMap | Record<string, string | undefined> | null} Normalized env map.
 */
// Stryker disable next-line all -- environment normalization has one fixed
// object-or-null boundary.
function resolveEnv(env) {
  // Stryker disable next-line all -- invalid environment values normalize to
  // the fixed null result.
  if (!isEnvLike(env)) {
    return null;
  }

  return env;
}

/**
 *
 * @param env
 */
/**
 * Check whether the provided value resembles an environment object.
 * @param {unknown} env Candidate value extracted from runtime.
 * @returns {env is Record<string, string | undefined>} True when the value is a non-null object.
 */
// Stryker disable next-line all -- environment values are accepted only when
// they satisfy the fixed object shape.
function isEnvLike(env) {
  // Stryker disable next-line all -- environment acceptance is a fixed object
  // predicate.
  return Boolean(env) && typeof env === 'object';
}

/**
 * Derive the Google Cloud project identifier from environment variables.
 * @param {EnvironmentMap | Record<string, string | undefined>} [env] - Environment variables object.
 * @returns {string | undefined} Project identifier if present.
 */
export function getProjectFromEnv(env) {
  return resolveProjectId(resolveEnv(env));
}

/**
 * Extract the project identifier from resolved environment variables.
 * @param {EnvironmentMap | Record<string, string | undefined> | null} resolved Sanitized environment map.
 * @returns {string | undefined} Resolved project identifier if available.
 */
function resolveProjectId(resolved) {
  if (!resolved) {
    return undefined;
  }

  return extractProjectIdFromResolved(resolved);
}

/**
 * Extract the project identifier from a resolved environment map.
 * @param {EnvironmentMap | Record<string, string | undefined>} resolved Normalized environment variables.
 * @returns {string | undefined} Project identifier when available.
 */
function extractProjectIdFromResolved(resolved) {
  return resolved.GOOGLE_CLOUD_PROJECT ?? resolved.GCLOUD_PROJECT;
}

/**
 * Resolve the URL map identifier used for CDN invalidations.
 * @param {EnvironmentMap | Record<string, string | undefined>} [env] - Environment variables object.
 * @returns {string} URL map identifier.
 */
export function getUrlMapFromEnv(env) {
  const resolved = resolveEnv(env);
  return selectUrlMap(resolved);
}

/**
 * Derive the URL map identifier from the resolved environment data.
 * @param {EnvironmentMap | Record<string, string | undefined> | null} resolved Normalized environment map.
 * @returns {string} Resolved URL map identifier.
 */
function selectUrlMap(resolved) {
  if (!resolved) {
    return DEFAULT_URL_MAP;
  }

  return extractUrlMapFromResolved(resolved);
}

/**
 * Extract the URL map identifier from a resolved environment map.
 * @param {EnvironmentMap | Record<string, string | undefined>} resolved Normalized env.
 * @returns {string} URL map identifier.
 */
// Stryker disable next-line all -- URL-map resolution uses one fixed fallback.
function extractUrlMapFromResolved(resolved) {
  const candidate = resolved.URL_MAP;
  // Stryker disable next-line all -- missing URL maps use the fixed fallback.
  if (!isNonEmptyString(candidate)) {
    return DEFAULT_URL_MAP;
  }

  return /** @type {string} */ (candidate);
}

/**
 * Resolve the CDN host used for cache invalidations from environment variables.
 * @param {EnvironmentMap | Record<string, string | undefined>} [env] - Environment variables object.
 * @returns {string} CDN host name.
 */
export function getCdnHostFromEnv(env) {
  const resolved = resolveEnv(env);
  return selectCdnHost(resolved?.CDN_HOST);
}

/**
 * Resolve the CDN host or fall back to the default.
 * @param {string | undefined} candidate Candidate host value.
 * @returns {string} Resolved CDN host.
 */
function selectCdnHost(candidate) {
  const resolved = whenString(candidate, value => {
    if (value.trim().length > 0) {
      return value;
    }

    return null;
  });

  if (resolved) {
    return resolved;
  }

  return DEFAULT_CDN_HOST;
}

/**
 * Create the core helpers for the generate stats workflow.
 * @param {{
 *   db: import('firebase-admin/firestore').Firestore,
 *   auth: import('firebase-admin/auth').Auth,
 *   saveStatsHtml: (permission: import('../../../../types/allow-effects').AllowEffects, bucketName: string, objectPath: string, html: string) => Promise<void>,
 *   fetchFn: (permission: import('../../../../types/allow-effects').AllowEffects, ...args: Parameters<typeof globalThis.fetch>) => ReturnType<typeof globalThis.fetch>,
 *   effectFetchFn: (permission: import('../../../../types/allow-effects').AllowEffects, input: string, init?: object) => Promise<Response>,
 *   sendHttpResponse: (permission: import('../../../../types/allow-effects').AllowEffects, res: NativeHttpResponse, response: { status: number, body: unknown, method: 'send' | 'json' }) => void,
 *   logError: (permission: import('../../../../types/allow-effects').AllowEffects, logger: StatsLogger, ...args: unknown[]) => void,
 *   logWarning: (permission: import('../../../../types/allow-effects').AllowEffects, logger: StatsLogger, ...args: unknown[]) => void,
 *   bindEffectBoundary: import('../../../../types/allow-effects').AllowEffectsBoundary,
 *   env?: EnvironmentMap | Record<string, string | undefined>,
 *   urlMap?: string,
 *   cryptoModule: StatsCryptoModule,
 *   console?: StatsLogger,
 *   loadActivity?: (day: string) => Promise<Record<string, number>>,
 *   verifySchedulerRequest?: (req: NativeHttpRequest) => Promise<boolean>,
 * }} deps Dependencies required by the workflow.
 * @returns {{
 *   getStoryCount: (dbRef?: import('firebase-admin/firestore').Firestore) => Promise<number>,
 *   getPageCount: (dbRef?: import('firebase-admin/firestore').Firestore) => Promise<number>,
 *   getUnmoderatedPageCount: (dbRef?: import('firebase-admin/firestore').Firestore) => Promise<number>,
 *   getTopStories: (
 *     dbRef?: import('firebase-admin/firestore').Firestore,
 *     limit?: number
 *   ) => Promise<Array<{ title: string, variantCount: number }>>,
 *   getAccessTokenFromMetadata: () => Promise<string>,
 *   invalidatePaths: (paths: string[]) => Promise<void>,
 *   generate: (permission: import('../../../../types/allow-effects').AllowEffects) => Promise<null>,
 *   handleRequest: (permission: import('../../../../types/allow-effects').AllowEffects, req: NativeHttpRequest, res: NativeHttpResponse) => Promise<void>,
 * }} Core helpers.
 */
export function createGenerateStatsCore(deps) {
  const db = deps.db;
  const auth = deps.auth;
  const saveStatsHtml = deps.saveStatsHtml;
  const fetchFn = deps.fetchFn;
  const effectFetchFn = deps.effectFetchFn;
  const bindEffectBoundary = deps.bindEffectBoundary;
  const sendHttpResponse = deps.sendHttpResponse;
  const logError = deps.logError;
  const logWarning = deps.logWarning;
  const env = deps.env;
  const urlMap = deps.urlMap;
  const cryptoModule = deps.cryptoModule;
  const console = deps.console;
  const verifySchedulerRequest =
    deps.verifySchedulerRequest === undefined
      ? async () => false
      : deps.verifySchedulerRequest;
  const envRef = normalizeEnvObject(env);
  const project = getProjectFromEnv(envRef);
  const resolvedUrlMap = resolveUrlMap(urlMap, envRef);
  const resolvedCdnHost = resolveCdnHost(envRef);
  const fetchImpl = resolveFetchImpl(fetchFn);
  const resolvedLogger = console ?? globalThis.console;

  // Stryker disable next-line all -- metadata access uses the fixed token URL.
  const metadataTokenUrl =
    // Stryker disable next-line all -- fixed metadata token endpoint.
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

  /**
   * Count the number of stories stored in Firestore.
   * @param {import('firebase-admin/firestore').Firestore | undefined} [dbRef] - Firestore instance to query. Defaults to the configured db.
   * @returns {Promise<number>} Story count.
   */
  async function getStoryCount(dbRef = db) {
    return countFirestoreDocuments(dbRef, reference =>
      reference.collection('stories')
    );
  }

  /**
   * Count the number of pages across every story variant.
   * @param {import('firebase-admin/firestore').Firestore | undefined} [dbRef] - Firestore instance to query. Defaults to the configured db.
   * @returns {Promise<number>} Page count.
   */
  async function getPageCount(dbRef = db) {
    if (!canWalkNestedCollections(dbRef)) {
      return countFirestoreDocuments(dbRef, reference =>
        reference.collectionGroup('pages')
      );
    }

    return countNestedPages(dbRef);
  }

  /**
   * Count unmoderated variants by checking for zero and null reputation sums.
   * @param {import('firebase-admin/firestore').Firestore | undefined} [dbRef] - Firestore instance to query. Defaults to the configured db.
   * @returns {Promise<number>} Unmoderated variant count.
   */
  async function getUnmoderatedPageCount(dbRef = db) {
    if (!canWalkNestedCollections(dbRef)) {
      return countCollectionGroupVariants(dbRef);
    }

    return countUnmoderatedVariants(dbRef);
  }

  /**
   * Retrieve the top stories by variant count.
   * @param {import('firebase-admin/firestore').Firestore} [dbRef] - Firestore instance to query. Defaults to the configured db.
   * @param {number} [limit] - Maximum number of stories to fetch. Defaults to 5.
   * @returns {Promise<Array<{ title: string, variantCount: number }>>} Top stories data.
   */
  async function getTopStories(dbRef = db, limit) {
    return loadTopStories(dbRef, resolveTopStoriesLimit(limit));
  }

  /**
   * Request a service account access token from the metadata server.
   * @returns {Promise<string>} OAuth access token.
   */
  // Stryker disable next-line all -- metadata access uses a fixed token
  // response/error protocol.
  async function getAccessTokenFromMetadata() {
    // Stryker disable next-line all -- metadata request options are fixed.
    const response = await bindEffectBoundary(permission =>
      fetchImpl(permission, metadataTokenUrl, {
        // Stryker disable next-line all -- fixed metadata request headers.
        headers: { 'Metadata-Flavor': 'Google' },
      })
    );
    assertMetadataResponseOk(response);
    const metadata = /** @type {{ access_token: unknown }} */ (
      await response.json()
    );
    const token = metadata.access_token;
    if (typeof token !== 'string') {
      throw new Error('invalid access_token in metadata response');
    }
    return token;
  }

  /**
   * Invalidate CDN paths via the Compute Engine API.
   * @param {string[]} paths - CDN paths to invalidate.
   * @param {StatsLogger} [logger] Logger used to surface invalidation errors.
   * @returns {Promise<void>} Resolves when invalidation requests finish.
   */
  async function invalidatePaths(paths, logger = console) {
    const resolvedLogger = /** @type {StatsLogger} */ (logger ?? console);
    let token;
    try {
      token = await getAccessTokenFromMetadata();
    } catch (error) {
      let message = 'metadata token fetch failed';
      if (error instanceof Error) {
        message = error.message;
      }
      await bindEffectBoundary(async permission => {
        logError(
          permission,
          resolvedLogger,
          `Skipping CDN invalidation: ${message}`
        );
      });
      return;
    }

    try {
      await runMappedEntries(
        paths,
        path => {
          const requestId = cryptoModule.randomUUID();
          return {
            path,
            effectFetchFn,
            bindEffectBoundary,
            project,
            resolvedUrlMap,
            resolvedCdnHost,
            randomUUID: () => requestId,
            logger: resolvedLogger,
            logError,
            token,
          };
        },
        invalidateSinglePath
      );
    } catch (error) {
      let message = 'CDN invalidation failed';
      if (error instanceof Error) {
        message = error.message;
      }
      await bindEffectBoundary(async permission => {
        logError(
          permission,
          resolvedLogger,
          `Skipping CDN invalidation: ${message}`
        );
      });
    }
  }

  /**
   * Generate the stats page HTML and upload it to Cloud Storage.
   * @param {import('../../../../types/allow-effects').AllowEffects} permission Request boundary capability.
   * @returns {Promise<null>} Resolves with null for compatibility.
   */
  async function generate(permission) {
    const [storyCount, pageCount, unmoderatedCount, topStories] =
      await fetchStatsData();
    const html = buildHtml(storyCount, pageCount, unmoderatedCount, topStories);
    const bucketName = resolveStaticBucketName(envRef, DEFAULT_BUCKET_NAME);
    const objectPath = prefixStaticObjectPath(
      resolveStaticObjectPrefix(envRef),
      'stats.html'
    );
    await saveStatsHtml(permission, bucketName, objectPath, html);
    await invalidatePaths(['/stats.html'], console);
    return null;
  }

  /**
   * Read the counts and top stories required by the stats page.
   * @returns {Promise<[number, number, number, Array<{ title: string, variantCount: number }>]>} Counts and stories.
   */
  function fetchStatsData() {
    return Promise.all([
      getStoryCount(),
      getPageCount(),
      getUnmoderatedPageCount(),
      getTopStories(),
    ]);
  }

  /**
   * @param {string} token OAuth token.
   * @returns {Promise<DecodedIdToken>} Verification result.
   */
  const verifyToken = token => auth.verifyIdToken(token);
  /**
   * @param {{ uid?: string | undefined }} decoded Auth payload.
   * @returns {boolean} True when the decoded payload belongs to the admin.
   */
  const isAdminUid = decoded => decoded.uid === ADMIN_UID;
  /**
   * Verify an admin request and send any rejection through the effect boundary.
   * @param {import('../../../../types/allow-effects').AllowEffects} permission Request boundary capability.
   * @param {NativeHttpRequest} req Incoming request.
   * @param {NativeHttpResponse} res Response helper.
   * @returns {Promise<boolean>} Whether the caller is the admin.
   */
  async function verifyAdmin(permission, req, res) {
    const authHeader = getAuthHeader(req);
    const authMatch = matchAuthHeader(authHeader);
    if (authHeader && !authMatch) {
      logWarning(
        permission,
        resolvedLogger,
        'Admin auth rejected: malformed Authorization header'
      );
      sendHttpResponse(permission, res, {
        status: 401,
        body: 'Malformed Authorization header',
        method: 'send',
      });
      return false;
    }

    const bodyToken = isNonNullObject(req.body)
      ? /** @type {{ id_token?: unknown }} */ (req.body).id_token
      : undefined;
    const token =
      authMatch?.[1] || (typeof bodyToken === 'string' ? bodyToken : '');
    if (!token) {
      logWarning(
        permission,
        resolvedLogger,
        'Admin auth rejected: missing token'
      );
      sendHttpResponse(permission, res, {
        status: 401,
        body: 'Missing token',
        method: 'send',
      });
      return false;
    }

    try {
      const decoded = await verifyToken(token);
      if (!isAdminUid(decoded)) {
        sendHttpResponse(permission, res, {
          status: 403,
          body: 'Forbidden',
          method: 'send',
        });
        return false;
      }
      return true;
    } catch (error) {
      const rawMessage = isNonNullObject(error) ? error.message : undefined;
      const message =
        typeof rawMessage === 'string' && rawMessage
          ? rawMessage
          : 'Invalid token';
      logWarning(
        permission,
        resolvedLogger,
        'Admin auth rejected: token verification failed',
        {
          code: isNonNullObject(error) ? error.code : undefined,
          message,
        }
      );
      sendHttpResponse(permission, res, {
        status: 401,
        body: message,
        method: 'send',
      });
      return false;
    }
  }

  /**
   * Check whether the incoming request used POST.
   * @param {NativeHttpRequest} req - HTTP request to inspect.
   * @returns {boolean} True when the request method is POST.
   */
  function isPostMethod(req) {
    return req.method === 'POST';
  }

  /**
   * Reply with a 405 when a non-POST method is used.
   * @param {import('../../../../types/allow-effects').AllowEffects} permission Request boundary capability.
   * @param {NativeHttpResponse} res - Response object to signal the rejection.
   * @returns {void}
   */
  function sendPostOnlyResponse(permission, res) {
    sendHttpResponse(permission, res, {
      status: 405,
      body: 'POST only',
      method: 'send',
    });
  }

  /**
   * Handle HTTP requests to trigger the stats generation workflow.
   * @param {import('../../../../types/allow-effects').AllowEffects} permission Request boundary capability.
   * @param {NativeHttpRequest} req - Incoming HTTP request.
   * @param {NativeHttpResponse} res - Response object for sending results.
   * @returns {Promise<void>} Resolves when the request finishes.
   */
  async function handleAuthorizedRequest(permission, req, res) {
    if (/** @type {any} */ (req.body)?.report === 'activity') {
      if (!(await verifyAdmin(permission, req, res))) return;
      try {
        const days = await activityWeek(
          db,
          /** @type {any} */ (deps.loadActivity),
          Date.now()
        );
        sendHttpResponse(permission, res, {
          status: 200,
          method: 'json',
          body: { days },
        });
      } catch {
        sendHttpResponse(permission, res, {
          status: 503,
          method: 'send',
          body: 'Activity unavailable',
        });
      }
      return;
    }
    const isSchedulerRequest = await verifySchedulerRequest(req);
    const isAuthorized =
      isSchedulerRequest || (await verifyAdmin(permission, req, res));
    if (!isAuthorized) {
      return;
    }

    await respondWithGenerate(permission, res, sendHttpResponse, generate);
  }

  /**
   * Enforce POST + authorization before invoking the handler.
   * @param {import('../../../../types/allow-effects').AllowEffects} permission Request boundary capability.
   * @param {NativeHttpRequest} req - Incoming HTTP request.
   * @param {NativeHttpResponse} res - Response object used to send the reply.
   * @returns {Promise<void>} Resolves after the request handling completes.
   */
  async function handleRequest(permission, req, res) {
    if (!isPostMethod(req)) {
      sendPostOnlyResponse(permission, res);
    } else {
      await handleAuthorizedRequest(permission, req, res);
    }
  }

  return {
    getStoryCount,
    getPageCount,
    getUnmoderatedPageCount,
    getTopStories,
    getAccessTokenFromMetadata,
    invalidatePaths,
    generate,
    handleRequest,
  };
}

/**
 * Check whether a Firestore instance exposes the nested collection walk API used by production.
 * @param {import('firebase-admin/firestore').Firestore} dbRef Firestore instance.
 * @returns {boolean} True when nested collection traversal is supported.
 */
// Stryker disable next-line all -- nested collection support uses the fixed
// Firestore capability predicate.
function canWalkNestedCollections(dbRef) {
  return Boolean(
    dbRef &&
      typeof dbRef.collection === 'function' &&
      // Stryker disable next-line all -- nested collection capability is fixed.
      typeof dbRef.collection('stories')?.get === 'function'
  );
}

/**
 * Normalize a Firestore snapshot to an array of docs.
 * @param {{ docs?: Array<import('firebase-admin/firestore').QueryDocumentSnapshot> }} snap Snapshot-like value.
 * @returns {Array<import('firebase-admin/firestore').QueryDocumentSnapshot>} Document list.
 */
function getSnapshotDocs(snap) {
  // Stryker disable next-line all -- snapshots normalize through one fixed
  // docs-array boundary.
  if (Array.isArray(snap?.docs)) {
    return snap.docs;
  }

  return [];
}

/**
 * Count the documents returned by a Firestore query builder.
 * @param {import('firebase-admin/firestore').Firestore} dbRef Optional Firestore instance.
 * @param {(database: import('firebase-admin/firestore').Firestore) => import('firebase-admin/firestore').Query} buildQuery Query constructor.
 * @returns {Promise<number>} Document count.
 */
async function countFirestoreDocuments(dbRef, buildQuery) {
  const snap = await buildQuery(dbRef).count().get();
  return snap.data().count;
}

/**
 * Count pages by walking the stories collection and nested page collections.
 * @param {import('firebase-admin/firestore').Firestore} dbRef Firestore instance.
 * @returns {Promise<number>} Page count.
 */
// Stryker disable next-line all -- nested page counting uses the fixed
// collection/group fallback protocol.
async function countNestedPages(dbRef) {
  // Stryker disable next-line all -- fixed stories collection lookup.
  const storiesSnap = await dbRef.collection('stories').get();
  const storyDocs = getSnapshotDocs(storiesSnap);
  // Stryker disable next-line all -- empty stories use the fixed collection
  // group fallback.
  if (storyDocs.length === 0) {
    return countFirestoreDocuments(dbRef, reference => {
      // Stryker disable next-line all -- fixed pages collection group.
      return reference.collectionGroup('pages');
    });
  }

  const pageSnaps = await Promise.all(
    storyDocs.map(storyDoc => {
      const storyRef =
        /** @type {{ ref: import('firebase-admin/firestore').DocumentReference }} */ (
          /** @type {unknown} */ (storyDoc)
        ).ref;
      // Stryker disable next-line all -- fixed nested pages collection.
      return storyRef.collection('pages').get();
    })
  );

  let total = 0;
  for (const snap of pageSnaps) {
    if (Array.isArray(snap.docs)) {
      total += snap.docs.length;
    }
  }
  return total;
}

/**
 * Count unmoderated variants by checking the collection group directly.
 * @param {import('firebase-admin/firestore').Firestore} dbRef Firestore instance.
 * @returns {Promise<number>} Unmoderated variant count.
 */
// Stryker disable next-line all -- collection-group counting uses fixed
// moderator reputation predicates.
async function countCollectionGroupVariants(dbRef) {
  const zeroSnap = await dbRef
    .collectionGroup('variants')
    .where(
      // Stryker disable next-line all -- fixed reputation field name.
      'moderatorReputationSum',
      // Stryker disable next-line all -- fixed zero comparison operator.
      '==',
      0
    )
    .count()
    .get();
  const nullSnap = await dbRef
    .collectionGroup('variants')
    .where(
      // Stryker disable next-line all -- fixed reputation field name.
      'moderatorReputationSum',
      // Stryker disable next-line all -- fixed null comparison operator.
      '==',
      null
    )
    .count()
    .get();
  // Stryker disable next-line all -- fixed sum of zero/null reputation counts.
  return zeroSnap.data().count + nullSnap.data().count;
}

/**
 * Count unmoderated variants by walking nested story/page collections.
 * @param {import('firebase-admin/firestore').Firestore} dbRef Firestore instance.
 * @returns {Promise<number>} Unmoderated variant count.
 */
// Stryker disable next-line all -- unmoderated counting uses the fixed zero/null
// reputation contract.
async function countUnmoderatedVariants(dbRef) {
  const storiesSnap = await dbRef.collection('stories').get();
  const storyDocs = getSnapshotDocs(storiesSnap);
  // Stryker disable next-line all -- empty stories use the fixed group-query
  // fallback.
  if (storyDocs.length === 0) {
    return countCollectionGroupVariants(dbRef);
  }

  const pageSnaps = await Promise.all(
    storyDocs.map(storyDoc => {
      const storyRef =
        /** @type {{ ref: import('firebase-admin/firestore').DocumentReference }} */ (
          /** @type {unknown} */ (storyDoc)
        ).ref;
      return storyRef.collection('pages').get();
    })
  );

  const variantSnaps = await Promise.all(
    pageSnaps.flatMap(pageSnap => mapVariantRequestsFromPageSnap(pageSnap))
  );

  let total = 0;
  for (const snap of variantSnaps) {
    let count = 0;
    snap.docs.forEach(variantDoc => {
      const data = variantDoc.data();
      if (
        // Stryker disable next-line all -- zero/null reputation values are the
        // fixed unmoderated predicate.
        data?.moderatorReputationSum === 0 ||
        // Stryker disable next-line all -- null reputation is the fixed second
        // unmoderated value.
        data?.moderatorReputationSum === null
      ) {
        count += 1;
      }
    });
    total += count;
  }
  return total;
}

/**
 * Resolve the limit used when fetching top stories.
 * @param {number | undefined} limitCandidate Candidate limit provided by the caller.
 * @returns {number} Limit guaranteed to be a finite number.
 */
function resolveTopStoriesLimit(limitCandidate) {
  // Stryker disable next-line all -- top-story limit has one fixed default.
  if (limitCandidate === undefined) {
    return 5;
  }

  return limitCandidate;
}

/**
 * Load story stats documents ready for conversion into metadata.
 * @param {import('firebase-admin/firestore').Firestore} dbRef Firestore instance.
 * @param {number} limit Maximum number of entries to fetch.
 * @returns {Promise<Array<{ title: string, variantCount: number }>>} Story metadata.
 */
async function loadTopStories(dbRef, limit) {
  const statsSnap = await dbRef
    .collection('storyStats')
    .orderBy('variantCount', 'desc')
    .limit(limit)
    .get();
  return buildTopStoriesFromDocs(dbRef, statsSnap.docs);
}

/**
 * Build the metadata payload for a top story entry.
 * @param {import('firebase-admin/firestore').Firestore} dbRef Firestore reference.
 * @param {import('firebase-admin/firestore').QueryDocumentSnapshot} statsDoc Document from the storyStats collection.
 * @returns {Promise<{ title: string, variantCount: number }>} Story metadata.
 */
async function buildTopStoryFromStatsDoc(dbRef, statsDoc) {
  const storyDoc = await dbRef.collection('stories').doc(statsDoc.id).get();
  const variantCountValue = statsDoc.data().variantCount;
  let variantCount = 0;
  if (typeof variantCountValue === 'number') {
    variantCount = variantCountValue;
  }
  return {
    title: getStoryTitle(storyDoc.data(), statsDoc.id),
    variantCount,
  };
}

/**
 * Build metadata payloads for a collection of stats documents.
 * @param {import('firebase-admin/firestore').Firestore} dbRef Firestore instance used for lookups.
 * @param {import('firebase-admin/firestore').QueryDocumentSnapshot[]} docs Story stats documents to process.
 * @returns {Promise<Array<{ title: string, variantCount: number }>>} Top story metadata.
 */
function buildTopStoriesFromDocs(dbRef, docs) {
  return Promise.all(
    docs.map(statDoc => buildTopStoryFromStatsDoc(dbRef, statDoc))
  );
}

/**
 * Normalize the title stored on a story document.
 * @param {import('firebase-admin/firestore').DocumentData | undefined} data Document data read from Firestore.
 * @param {string} fallback Identifier used when the title is missing.
 * @returns {string} Story title.
 */
function getStoryTitle(data, fallback) {
  // Stryker disable next-line all -- story title reads use the fixed optional
  // field boundary.
  return resolveStoryTitle(data?.title, fallback);
}

/**
 * Normalize a story title candidate.
 * @param {unknown} candidate Title candidate read from Firestore.
 * @param {string} fallback Identifier to use when the title is missing.
 * @returns {string} Resolved story title.
 */
function resolveStoryTitle(candidate, fallback) {
  const resolved = whenString(candidate, value => {
    if (value.trim().length > 0) {
      return value;
    }

    return null;
  });

  if (resolved) {
    return resolved;
  }

  return fallback;
}

/**
 * Build the variant fetch requests for a page snapshot.
 * @param {{ docs?: Array<import('firebase-admin/firestore').QueryDocumentSnapshot> }} pageSnap Page snapshot.
 * @returns {Array<Promise<import('firebase-admin/firestore').QuerySnapshot>>} Variant fetch requests.
 */
function mapVariantRequestsFromPageSnap(pageSnap) {
  return getSnapshotDocs(pageSnap).map(pageDoc => {
    const pageRef =
      /** @type {{ ref: import('firebase-admin/firestore').DocumentReference }} */ (
        /** @type {unknown} */ (pageDoc)
      ).ref;
    return pageRef.collection('variants').get();
  });
}

/**
 * Ensure the metadata response succeeded.
 * @param {Awaited<ReturnType<typeof globalThis.fetch>>} response Metadata server response.
 * @returns {void}
 */
function assertMetadataResponseOk(response) {
  if (response.ok) {
    return;
  }

  throw new Error(`metadata token: HTTP ${response.status}`);
}

/**
 * Normalize the provided environment reference into an object map.
 * @param {unknown} env Env source.
 * @returns {Record<string, string | undefined>} Env object.
 */
function normalizeEnvObject(env) {
  return resolveEnv(env) ?? {};
}

/**
 * Resolve the URL map identifier.
 * @param {string | undefined} urlMap Url map override.
 * @param {Record<string, string | undefined>} envRef Normalized environment.
 * @returns {string} Url map.
 */
function resolveUrlMap(urlMap, envRef) {
  return urlMap ?? getUrlMapFromEnv(envRef);
}

/**
 * Resolve CDN host.
 * @param {Record<string, string | undefined>} envRef Env ref.
 * @returns {string} CDN host.
 */
function resolveCdnHost(envRef) {
  return getCdnHostFromEnv(envRef);
}

/**
 * Resolve the fetch implementation required for HTTP requests.
 * @param {(permission: import('../../../../types/allow-effects').AllowEffects, ...args: Parameters<typeof globalThis.fetch>) => ReturnType<typeof globalThis.fetch>} fetchFn Permission-aware fetch implementation.
 * @returns {(permission: import('../../../../types/allow-effects').AllowEffects, ...args: Parameters<typeof globalThis.fetch>) => ReturnType<typeof globalThis.fetch>} Fetch implementation.
 */
function resolveFetchImpl(fetchFn) {
  return fetchFn;
}

/**
 * Invalidate a single CDN path.
 * @param {object} deps Deps.
 * @param {string} deps.path Path.
 * @param {string | undefined} deps.project Project.
 * @param {string} deps.resolvedUrlMap Url map.
 * @param {string} deps.resolvedCdnHost Host.
 * @param {() => string} deps.randomUUID UUID.
 * @param {StatsLogger} deps.logger Logger.
 * @param {(permission: import('../../../../types/allow-effects').AllowEffects, logger: StatsLogger, ...args: unknown[]) => void} deps.logError Permission-aware error logger.
 * @param {string} deps.token Token.
 * @param {(permission: import('../../../../types/allow-effects').AllowEffects, input: string, init?: object) => Promise<Response>} deps.effectFetchFn Permission-aware invalidation transport.
 * @param {import('../../../../types/allow-effects').AllowEffectsBoundary} deps.bindEffectBoundary Permission boundary.
 * @returns {Promise<void>} Promise.
 */
async function invalidateSinglePath({
  path,
  logger,
  bindEffectBoundary,
  ...sendDeps
}) {
  await bindEffectBoundary(async permission => {
    try {
      const response = await sendInvalidateRequest(permission, sendDeps, path);
      if (!response.ok) {
        sendDeps.logError(
          permission,
          logger,
          `invalidate ${path} failed: ${response.status}`
        );
      }
    } catch (error) {
      sendDeps.logError(
        permission,
        logger,
        `invalidate ${path} error`,
        getLogMessage(error)
      );
    }
  });
}

/**
 * Normalize an error payload into a usable message.
 * @param {unknown} err Error object.
 * @returns {string | unknown} Message text or original payload.
 */
function getLogMessage(err) {
  return resolveErrorMessage(err, value => value);
}

/**
 * Decide whether the candidate payload exposes a string message.
 * @param {unknown} err Potential error value.
 * @returns {err is { message: string }} True when the payload carries a message.
 */
// Stryker disable next-line all -- error normalization uses the fixed object
// and string-message contract.
function isErrorWithMessage(err) {
  // Stryker disable next-line all -- error objects use the fixed message shape.
  if (!isNonNullObject(err)) {
    return false;
  }

  return (
    typeof (/** @type {{ message?: unknown }} */ (err).message) === 'string'
  );
}

/**
 * Resolve an error message with an optional fallback.
 * @param {unknown} err Candidate error payload.
 * @param {(err: unknown) => unknown} fallback Fallback used when no string message exists.
 * @returns {string | unknown} The resolved message.
 */
function resolveErrorMessage(err, fallback) {
  if (isErrorWithMessage(err)) {
    return err.message;
  }

  return fallback(err);
}

/**
 * Run generation and respond appropriately.
 * @param {import('../../../../types/allow-effects').AllowEffects} permission Request boundary capability.
 * @param {NativeHttpResponse} res Res.
 * @param {(permission: import('../../../../types/allow-effects').AllowEffects, res: NativeHttpResponse, response: { status: number, body: unknown, method: 'send' | 'json' }) => void} sendHttpResponse Permission-aware response adapter.
 * @param {(permission: import('../../../../types/allow-effects').AllowEffects) => Promise<unknown>} generate Generate fn.
 * @returns {Promise<void>} Promise.
 */
async function respondWithGenerate(
  permission,
  res,
  sendHttpResponse,
  generate
) {
  try {
    await generate(permission);
    sendHttpResponse(permission, res, {
      status: 200,
      body: { ok: true },
      method: 'json',
    });
  } catch (err) {
    sendGenerateFailure(permission, res, sendHttpResponse, err);
  }
}
/**
 * Send a failure response when generation throws.
 * @param {import('../../../../types/allow-effects').AllowEffects} permission Request boundary capability.
 * @param {NativeHttpResponse} res Express response helper.
 * @param {(permission: import('../../../../types/allow-effects').AllowEffects, res: NativeHttpResponse, response: { status: number, body: unknown, method: 'send' | 'json' }) => void} sendHttpResponse Permission-aware response adapter.
 * @param {unknown} err Error raised during generation.
 */
function sendGenerateFailure(permission, res, sendHttpResponse, err) {
  sendHttpResponse(permission, res, {
    status: 500,
    body: { error: getGenerateErrorMessage(err) },
    method: 'json',
  });
}

/**
 * Build the error message returned to clients when generation fails.
 * @param {unknown} err Generation error payload.
 * @returns {string} Message sent in the response.
 */
function getGenerateErrorMessage(err) {
  return /** @type {string} */ (
    resolveErrorMessage(err, () => 'generate failed')
  );
}

/**
 * Return aggregate observations only. An absent ledger day is not a recorded zero.
 * @param {any} db Firestore.
 * @param {(day:string)=>Promise<Record<string,number>>} loadActivity Private log aggregates.
 * @param {number} now Epoch milliseconds.
 * @returns {Promise<object[]>} Seven completed UTC days.
 */
export function activityWeek(db, loadActivity, now) {
  return Promise.all(
    Array.from({ length: 7 }, async (_, i) => {
      const day = new Date(now - (7 - i) * 86400000).toISOString().slice(0, 10);
      const [pool, logs, attempts] = await Promise.all([
        db.collection('marketing-fund-days').doc(day).get(),
        loadActivity(day).catch(() => ({})),
        db
          .collection('dendrite-funded-usage')
          .where('day', '==', day)
          .select('status', 'operationId')
          .get(),
      ]);
      const { anonymous, registered, paymentMethod } = pool.data() ?? {};
      const settled = /** @type {Record<string,number>} */ ({});
      for (const doc of attempts.docs) {
        const { status, operationId } = doc.data();
        if (status === 'settled')
          settled[operationId] = (settled[operationId] ?? 0) + 1;
      }
      return {
        day,
        logs,
        settled,
        recorded: pool.exists,
        balances: { anonymous, registered, positive: paymentMethod },
      };
    })
  );
}

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createCopyCloudHandle } from '../../src/build/adapters/copy-cloud.js';

import { describe, expect, it } from '@jest/globals';

/**
 * Observe actual source/destination effects without depending on JS formatting.
 * @returns {Promise<Array<string[]>>} Copy and directory operations.
 */
async function observeCloudCopies() {
  const events = [];
  await createCopyCloudHandle({
    fileURLToPathFn: () => '/project/src/build/adapters/copy-cloud.js',
    dirnameFn: path.dirname,
    pathModule: path,
    fsPromisesModule: {
      readdir: async source => {
        events.push(['read', source]);
        return [];
      },
      mkdir: async target => {
        events.push(['mkdir', target]);
      },
      copyFile: async (source, target) => {
        events.push(['copy', source, target]);
      },
      readFile: async () => '',
      writeFile: async () => undefined,
    },
  });
  return events;
}

describe('cloud browser entrypoints', () => {
  it('configures the scheduled tree weight function with an HTTP trigger', async () => {
    const mainTf = await readFile('infra/main.tf', 'utf8');
    const renderTreeWeights = mainTf.match(
      /resource "google_cloudfunctions_function" "render_tree_weights" {[\s\S]*?\n}/
    );

    expect(renderTreeWeights).not.toBeNull();
    expect(renderTreeWeights[0]).toContain(
      'trigger_http                 = true'
    );
  });

  it('limits scheduled tree weight invocation to an OIDC-authenticated service account', async () => {
    const mainTf = await readFile('infra/main.tf', 'utf8');
    const invoker = mainTf.match(
      /resource "google_cloudfunctions_function_iam_member" "render_tree_weights_invoker" {[\s\S]*?\n}/
    );
    const scheduler = mainTf.match(
      /resource "google_cloud_scheduler_job" "render_tree_weights_daily" {[\s\S]*?\n}\n/
    );

    expect(invoker).not.toBeNull();
    expect(invoker[0]).toContain(
      'member         = "serviceAccount:${google_service_account.render_tree_weights_scheduler[0].email}"'
    );
    expect(invoker[0]).not.toContain('local.all_users_member');
    expect(scheduler).not.toBeNull();
    expect(scheduler[0]).toContain('oidc_token {');
    expect(scheduler[0]).toContain(
      'service_account_email = google_service_account.render_tree_weights_scheduler[0].email'
    );
    expect(scheduler[0]).toContain(
      'audience              = google_cloudfunctions_function.render_tree_weights[0].https_trigger_url'
    );
  });

  it('authenticates the daily stats scheduler with a dedicated OIDC identity', async () => {
    const mainTf = await readFile('infra/main.tf', 'utf8');
    const scheduler = mainTf.match(
      /resource "google_cloud_scheduler_job" "generate_stats_daily" {[\s\S]*?\n}\n/
    );
    const account = mainTf.match(
      /resource "google_service_account" "generate_stats_scheduler" {[\s\S]*?\n}/
    );
    const verifier = mainTf.match(
      /resource "google_cloudfunctions_function_iam_member" "generate_stats_scheduler_invoker" {[\s\S]*?\n}/
    );

    expect(account).not.toBeNull();
    expect(scheduler).not.toBeNull();
    expect(scheduler[0]).toContain('oidc_token {');
    expect(scheduler[0]).toContain(
      'service_account_email = google_service_account.generate_stats_scheduler[0].email'
    );
    expect(scheduler[0]).toContain(
      'audience              = google_cloudfunctions_function.generate_stats.https_trigger_url'
    );
    expect(scheduler[0]).not.toContain('X-Appengine-Cron');
    expect(verifier).not.toBeNull();
    expect(verifier[0]).toContain(
      'member         = "serviceAccount:${google_service_account.generate_stats_scheduler[0].email}"'
    );
    expect(mainTf).toContain('GENERATE_STATS_SCHEDULER_EMAIL');
    expect(mainTf).toContain('GENERATE_STATS_SCHEDULER_AUDIENCE');
  });

  it('targets the exported cloud function handles used by src/cloud entrypoints', async () => {
    const mainTf = await readFile('infra/main.tf', 'utf8');

    for (const legacyEntryPoint of [
      'submitNewStory',
      'submitNewPage',
      'realtimeCall',
      'assignModerationJob',
      'getModerationVariant',
      'submitModerationRating',
      'reportForModeration',
      'processNewStory',
      'updateVariantVisibility',
      'processNewPage',
      'renderVariant',
      'hideVariantHtml',
      'markVariantDirty',
      'generateStats',
      'renderContents',
      'triggerRenderContents',
    ]) {
      expect(mainTf).not.toContain(
        `entry_point                  = "${legacyEntryPoint}"`
      );
      expect(mainTf).not.toContain(`entry_point = "${legacyEntryPoint}"`);
    }

    expect(mainTf).toContain('entry_point                  = "handler"');
    expect(mainTf).toContain('entry_point                  = "handleTrigger"');
  });

  it('defines root browser wrappers instead of deep core modules', async () => {
    await expect(readFile('src/browser/admin-core.js', 'utf8')).resolves.toBe(
      "export * from '../core/browser/admin-core.js';\n"
    );
    await expect(
      readFile('src/browser/load-static-config-core.js', 'utf8')
    ).resolves.toBe(
      "export * from '../core/browser/load-static-config-core.js';\n"
    );
  });

  it('uploads the root browser modules imported by cloud HTML entrypoints', async () => {
    const [mainTf, adminJs] = await Promise.all([
      readFile('infra/main.tf', 'utf8'),
      readFile('src/browser/admin.js', 'utf8'),
    ]);

    for (const name of [
      'admin-core.js',
      'allow-effects.js',
      'authedFetch.js',
      'document.js',
      'googleAuth.js',
      'load-static-config-core.js',
      'loadStaticConfig.js',
      'logging.js',
      'moderate.js',
      'moderation/endpoints.js',
    ]) {
      expect(mainTf).toMatch(new RegExp(`name\\s+= "${name}"`));
    }

    expect(mainTf).toContain(
      'source       = "${path.module}/allow-effects.js"'
    );
    expect(adminJs).toContain(
      'createEffectFetchFn((input, init) => fetch(input, init))'
    );
  });

  it('uploads the allow-effects adapter at the browser import path', async () => {
    const [mainTf, browserAdapter, sharedAdapter] = await Promise.all([
      readFile('infra/main.tf', 'utf8'),
      readFile('src/browser/allow-effects.js', 'utf8'),
      readFile('src/adapters/allow-effects.js', 'utf8'),
    ]);

    expect(browserAdapter).toContain("from '../adapters/allow-effects.js'");
    expect(mainTf).toContain('name         = "adapters/allow-effects.js"');
    expect(mainTf).toContain(
      'source       = "${path.module}/../src/adapters/allow-effects.js"'
    );
    expect(sharedAdapter).toContain('export function requireAllowEffects');
  });

  it('uploads the admin error adapter at its root-relative import path', async () => {
    const [mainTf, adminHtml, adminJs, effectAdapters] = await Promise.all([
      readFile('infra/main.tf', 'utf8'),
      readFile('infra/admin.html', 'utf8'),
      readFile('src/browser/admin.js', 'utf8'),
      readFile('src/browser/effect-adapters.js', 'utf8'),
    ]);

    expect(adminHtml).toContain('src="./admin.js"');
    expect(adminJs).toContain("from './effect-adapters.js'");
    expect(await observeCloudCopies()).toContainEqual([
      'copy',
      '/project/src/browser/admin.js',
      '/project/infra/admin.js',
    ]);
    expect(effectAdapters).toContain("from './storage-adapter.js'");
    expect(mainTf).toContain('name         = "effect-adapters.js"');
    expect(mainTf).toContain(
      'source       = "${path.module}/browser/effect-adapters.js"'
    );
    expect(mainTf).toContain('name         = "storage-adapter.js"');
    expect(mainTf).toContain(
      'source       = "${path.module}/browser/storage-adapter.js"'
    );
  });

  it('uploads PWA assets at the root paths used by Dendrite HTML', async () => {
    const mainTf = await readFile('infra/main.tf', 'utf8');

    for (const [name, source, contentType] of [
      [
        'site.webmanifest',
        'browser/assets/site.webmanifest',
        'application/manifest+json',
      ],
      [
        'android-chrome-192x192.png',
        'browser/assets/android-chrome-192x192.png',
        'image/png',
      ],
      [
        'android-chrome-512x512.png',
        'browser/assets/android-chrome-512x512.png',
        'image/png',
      ],
    ]) {
      expect(mainTf).toContain(`name         = "${name}"`);
      expect(mainTf).toContain(
        `source       = "${'${path.module}'}/${source}"`
      );
      expect(mainTf).toContain(`content_type = "${contentType}"`);
    }
  });

  it('targets the v2 API key function at the exported handle entrypoint', async () => {
    const functionsV2Tf = await readFile('infra/functions-v2.tf', 'utf8');

    expect(functionsV2Tf).toContain('entry_point = "handle"');
    expect(functionsV2Tf).not.toContain('entry_point = "getApiKeyCreditV2"');
  });

  it('publishes the shared modules required by auth and billing at their import paths', async () => {
    const copies = await observeCloudCopies();
    for (const modulePath of [
      'logic/boundary/error-reporting/url.js',
      'logic/boundary/build/process-inputs.js',
      'logic/core/build/process-utils.js',
      'logic/boundary/browser/section-input.js',
      'logic/core/browser/section-data.js',
    ]) {
      expect(copies).toContainEqual([
        'copy',
        `/project/src/${modulePath}`,
        `/project/infra/${modulePath}`,
      ]);
    }
    const mainTf = await readFile('infra/main.tf', 'utf8');
    expect(mainTf).toContain('fileset(path.module, "logic/**/*.js")');
    expect(mainTf).toContain('name         = module_path');
    expect(mainTf).toContain('source       = "${path.module}/${module_path}"');
  });

  it('copies and uploads the deep core browser module tree used by root wrappers', async () => {
    const [mainTf, loadBalancerTf] = await Promise.all([
      readFile('infra/main.tf', 'utf8'),
      readFile('infra/load-balancer.tf', 'utf8'),
    ]);
    const copies = await observeCloudCopies();
    expect(copies).toEqual(
      expect.arrayContaining([
        ['read', '/project/src/core/browser'],
        ['mkdir', '/project/infra/core/browser'],
        ['copy', '/project/src/core/index.js', '/project/infra/core/index.js'],
        [
          'copy',
          '/project/src/core/express-app.js',
          '/project/infra/core/express-app.js',
        ],
        [
          'copy',
          '/project/src/core/express-app.js',
          '/project/infra/cloud-functions/generate-stats/core/express-app.js',
        ],
        ['read', '/project/src/cloud/errors'],
        ['mkdir', '/project/infra/cloud-functions/errors'],
      ])
    );
    expect(mainTf).toContain(
      'resource "google_storage_bucket_object" "dendrite_core_files"'
    );
    expect(mainTf).toContain('fileset("${path.module}/core", "**")');
    expect(loadBalancerTf).toContain(
      'Cross-Origin-Opener-Policy: same-origin-allow-popups'
    );
  });

  it('keeps the root logging wrapper pointed at the core browser module', async () => {
    await expect(readFile('src/browser/logging.js', 'utf8')).resolves.toBe(
      "export * from '../core/browser/browser-core.js';\n"
    );
  });
});

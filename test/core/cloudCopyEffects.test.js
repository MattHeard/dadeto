import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from '@jest/globals';
import { createCopyCloudHandle } from '../../src/build/adapters/copy-cloud.js';
import {
  observeCloudCopyEffects,
  summarizeCloudCopyEffects,
} from '../fixtures/typed-logic/cloud-copy-effects.js';

const baseline = JSON.parse(
  readFileSync(
    new URL(
      '../fixtures/typed-logic/cloud-copy-baseline.json',
      import.meta.url
    ),
    'utf8'
  )
);
const heatPumpAssets = JSON.parse(
  readFileSync(
    new URL('../fixtures/typed-logic/heat-pump-assets.json', import.meta.url),
    'utf8'
  )
);
const destination =
  '/reference/infra/cloud-functions/object-minute-rental-search/';
const wgs84Copies = [
  ['/reference/src/adapters/wgs84.js', `${destination}adapters/wgs84.js`],
  [
    '/reference/src/logic/boundary/wgs84/coordinates.js',
    `${destination}logic/boundary/wgs84/coordinates.js`,
  ],
  [
    '/reference/src/logic/core/wgs84/wgs84.js',
    `${destination}logic/core/wgs84/wgs84.js`,
  ],
  [
    '/reference/src/build/assets/wgs84/root.js.txt',
    `${destination}core/wgs84.js`,
  ],
  [
    '/reference/src/build/assets/wgs84/index.js.txt',
    `${destination}core/wgs84/index.js`,
  ],
  [
    '/reference/src/build/assets/wgs84/math.js.txt',
    `${destination}core/wgs84/wgs84.js`,
  ],
  [
    '/reference/src/build/assets/wgs84/toy.js.txt',
    `${destination}core/browser/toys/2026-08-20/wgs84Distance.js`,
  ],
];

const sessionConfig = 'logic/core/cloud/realtime-call/session-config.js';
const sharedPaths = [
  'logic/core/build/process-utils.js',
  'logic/boundary/build/process-inputs.js',
  sessionConfig,
];

/**
 * Check all migrated files before projecting the original process copy steps.
 * @param {string[][]} copies Recorded source and destination pairs.
 * @returns {string[][]} Historical paths for the immutable digest comparison.
 */
function originalProcessCopies(copies) {
  const targets = copies
    .filter(
      ([source, target]) =>
        source === '/reference/src/core/browser/witness.js' &&
        target.startsWith('/reference/infra/cloud-functions/')
    )
    .map(([, target]) => target.slice(0, -'core/browser/witness.js'.length));
  for (const root of ['/reference/infra/', ...targets]) {
    const pair = ['/reference/src/core/index.js', `${root}core/index.js`];
    const index = copies.findIndex(([, target]) => target === pair[1]);
    expect(copies[index]).toEqual(pair);
    copies[index] = [pair[0], `${root}core/commonCore.js`];
  }
  const expected = targets.flatMap(root =>
    sharedPaths.map(file => [`/reference/src/${file}`, root + file])
  );
  expected.push([
    `/reference/src/${sessionConfig}`,
    `/reference/infra/cloud-functions/realtime-call/cloud/realtime-call/${sessionConfig}`,
  ]);
  const start = copies.findIndex(([source]) => source === expected[0][0]);
  expect(copies.slice(start, start + expected.length)).toEqual(expected);
  const old = 'core/build/process-utils.js';
  const restored = [...copies];
  restored.splice(
    start,
    expected.length,
    ...targets.map(root => [`/reference/src/${old}`, root + old])
  );
  return restored.flatMap(pair => {
    const [source, target] = pair;
    if (
      source !== '/reference/src/core/browser/witness.js' ||
      !target.startsWith('/reference/infra/cloud-functions/')
    )
      return [pair];
    return [
      pair,
      pair.map(file => file.replace('/core/browser/', '/core/build/')),
    ];
  });
}

const retiredAdmin = JSON.parse(
  readFileSync(
    new URL(
      '../fixtures/typed-logic/retired-admin-effects.json',
      import.meta.url
    ),
    'utf8'
  )
);

/**
 * Restore only the retired admin forwarding operations for the original digest.
 * @param {Awaited<ReturnType<typeof observeCloudCopyEffects>>} effects Recorded deployment effects.
 * @param {number} index Immutable payload scenario.
 */
function projectAdminEffects(effects, index) {
  expect(JSON.stringify(effects)).not.toContain('verifyAdmin.js');
  for (const [position, pair] of retiredAdmin.copies) {
    effects.copies.splice(position, 0, pair);
  }
  for (const key of ['reads', 'writes', 'rewrites']) {
    const rows = effects[key];
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      const path = key === 'rewrites' ? row : row[0];
      if (!path.includes('/firestore.js')) continue;
      const file = path.replace('/firestore.js', '/verifyAdmin.js');
      rows.splice(i, 0, key === 'rewrites' ? file : [file, row[1]]);
    }
    if (key === 'reads' || index === 1) {
      const [stats, dirty, shared] = retiredAdmin[key];
      const end = key === 'reads' ? rows.length - 54 : rows.length;
      rows.splice(end - 1, 0, stats);
      rows.splice(end + 1, 0, dirty, shared);
    }
  }
  if (index === 1) {
    // The mixed payload changes all ten historical rewrites per package after the 27 entrypoints.
    const batch = effects.writes.slice(27, 297);
    expect(batch).toHaveLength(270);
    for (const entry of batch) {
      expect(entry[1]).toBe(retiredAdmin.currentDigest);
      entry[1] = retiredAdmin.priorDigest;
    }
  }
}

/**
 * Restore the two removed utilities beside submit-shared for the original digest.
 * @param {Awaited<ReturnType<typeof observeCloudCopyEffects>>} effects Recorded deployment effects.
 * @param {number} index Immutable payload scenario.
 */
function projectRetiredUtilities(effects, index) {
  expect(JSON.stringify(effects)).not.toMatch(/(?:parallel|handler)-utils\.js/);
  const originalCount = effects.copies.length;
  effects.copies = effects.copies.flatMap(pair => {
    if (pair[0] !== '/reference/src/core/cloud/submit-shared.js') return [pair];
    return [
      pair,
      ...['handler-utils.js', 'parallel-utils.js'].map(file =>
        pair.map(value => value.replace('submit-shared.js', file))
      ),
    ];
  });
  expect(effects.copies).toHaveLength(originalCount + 108);
  if (index === 1) {
    // Nine shared imports per function in the mixed input now leave the retired specifier alone.
    const batch = effects.writes.slice(27, 270);
    expect(batch).toHaveLength(243);
    for (const entry of batch) {
      expect(entry[1]).toBe(
        'e264d17c7871c6dc79ef36ed8d5ac9532df804ce63015005771a77bcb552774a'
      );
      entry[1] = retiredAdmin.currentDigest;
    }
  }
}

/**
 * Restore only the retired root copies for the pinned package comparison.
 * @param {Awaited<ReturnType<typeof observeCloudCopyEffects>>} effects Recorded deployment effects.
 */
function projectCreditCopies(effects) {
  const creditRoot = '/reference/infra/cloud-functions/get-api-key-credit-v2/';
  for (const [file, anchor, offset] of [
    ['get-api-key-credit-v2-core.js', 'cloud-core.js', 0],
    ['get-api-key-credit-snapshot.js', 'get-api-key-credit-v2-gcf.js', 1],
  ]) {
    const target = creditRoot + file;
    expect(effects.copies.some(([, path]) => path === target)).toBe(false);
    const position = effects.copies.findIndex(
      ([, path]) => path === creditRoot + anchor
    );
    expect(position).toBeGreaterThan(-1);
    effects.copies.splice(position + offset, 0, [
      `/reference/src/core/cloud/get-api-key-credit-v2/${file}`,
      target,
    ]);
  }
}

/**
 * Check removal of moderation and page helper copies and rewrites before the original digest.
 * @param {Awaited<ReturnType<typeof observeCloudCopyEffects>>} effects Recorded deployment effects.
 */
function projectRetiredCloudHelpers(effects) {
  const moderation = '/reference/infra/cloud-functions/get-moderation-variant/';
  const anchor = effects.copies.findIndex(
    ([, target]) => target === `${moderation}get-moderation-variant-gcf.js`
  );
  expect(anchor).toBeGreaterThan(-1);
  expect(
    effects.copies.some(([, target]) => target === `${moderation}cors.js`)
  ).toBe(false);
  effects.copies.splice(anchor + 1, 0, [
    '/reference/src/core/cloud/get-moderation-variant/cors.js',
    `${moderation}cors.js`,
  ]);
  expect(JSON.stringify(effects)).not.toContain('/helpers.js');
  const end = effects.copies.findIndex(
    ([, target]) =>
      target ===
      '/reference/infra/cloud-functions/submit-new-page/submit-new-page-core.js'
  );
  expect(end).toBeGreaterThan(-1);
  const source = '/reference/src/core/cloud/submit-new-page/helpers.js';
  effects.copies.splice(
    end + 1,
    0,
    [source, '/reference/infra/core/cloud/submit-new-page/helpers.js'],
    [source, '/reference/infra/cloud-functions/submit-new-page/helpers.js']
  );
  for (const key of ['reads', 'writes', 'rewrites']) {
    const rows = effects[key];
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      const file = key === 'rewrites' ? row : row[0];
      if (!file.includes('/common-core.js')) continue;
      const helper = file.replace('/common-core.js', '/helpers.js');
      rows.splice(i + 1, 0, key === 'rewrites' ? helper : [helper, row[1]]);
    }
  }
}

/**
 * Verify every shared logic copy before comparing the historical plan.
 * @param {Awaited<ReturnType<typeof observeCloudCopyEffects>>} effects Recorded deployment effects.
 */
function projectSharedLogic(effects) {
  const commonReads = effects.copies
    .filter(
      ([source, target]) =>
        source === '/reference/src/core/index.js' &&
        target.endsWith('/core/index.js') &&
        target.startsWith('/reference/infra/cloud-functions/')
    )
    .map(([, target]) => [
      target.replace('core/index.js', 'commonCore.js'),
      'utf8',
    ]);
  expect(commonReads).toHaveLength(27);
  expect(effects.reads.splice(-commonReads.length)).toEqual(commonReads);
  for (const file of sharedPaths.slice(0, 2)) {
    const target = `/reference/infra/${file}`;
    const index = effects.copies.findIndex(([, path]) => path === target);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(effects.copies.splice(index, 1)).toEqual([
      [`/reference/src/${file}`, target],
    ]);
  }
  const sectionModules = [
    'logic/core/browser/section-data.js',
    'logic/core/browser/storageLens.js',
    'logic/core/browser/memoryStorageLens.js',
    'logic/boundary/browser/localStorageLens.js',
    'logic/core/browser/toyLayout.js',
    'logic/core/browser/game/mosslight-valley/combat.js',
    'logic/core/browser/game/mosslight-valley/controls.js',
    'logic/core/browser/game/mosslight-valley/content.js',
    'logic/core/browser/game/mosslight-valley/tileGenerator.js',
    'logic/core/browser/game/mosslight-valley/scenery.js',
    'logic/core/browser/game/mosslight-valley/dialogueRows.js',
    'logic/core/browser/game/mosslight-valley/sprites.js',
    'logic/core/browser/game/mosslight-valley/activities.js',
    'logic/core/browser/game/mosslight-valley/actors.js',
    'logic/core/browser/game/mosslight-valley/world.js',
    'logic/core/browser/game/mosslight-valley/dialogue.js',
    'logic/core/browser/game/mosslight-valley/quests.js',
    'logic/boundary/browser/game/mosslight-valley/audio.js',
    'logic/boundary/browser/game/mosslight-valley/input.js',
    'logic/core/browser/game/controllerActions.js',
    'logic/core/browser/game/the-commons-of-tomorrow/version.js',
    'logic/core/browser/game/simulationCore.js',
    'logic/boundary/nullableObject.js',
    'logic/core/browser/game/threefold/crisisTime.js',
    'logic/boundary/browser/game/threefold/crisis.js',
    'logic/core/browser/game/threefold/outcome.js',
    'logic/boundary/browser/game/chronoflow/tide.js',
    'logic/boundary/browser/game/chronoflow/networkClock.js',
    'logic/boundary/browser/game/chronoflow/flowVisual.js',
    'logic/boundary/browser/game/chronoflow/cellReadout.js',
    'logic/core/browser/game/threefold/episode-values.js',
    'logic/core/browser/game/neon-covenant/recordFromKeys.js',
    'logic/core/browser/game/neon-covenant/infrastructure.js',
    'logic/boundary/browser/game/neon-covenant/infrastructure.js',
    'logic/core/browser/game/neon-covenant/content.js',
    'logic/core/browser/game/neon-covenant/epilogue.js',
    'logic/core/browser/game/neon-covenant/campaign.js',
    'logic/core/browser/game/neon-covenant/distress.js',
    'logic/core/browser/game/neon-covenant/research.js',
    'logic/core/browser/game/neon-covenant/evaluation.js',
    'logic/core/browser/game/neon-covenant/contracts.js',
    'logic/core/browser/game/neon-covenant/operations.js',
    'logic/core/browser/game/neon-covenant/staffProfiles.js',
    'logic/core/browser/game/neon-covenant/planning.js',
    'logic/core/browser/game/neon-covenant/personnel.js',
    'logic/core/browser/game/neon-covenant/incidents.js',
    'logic/core/browser/game/neon-covenant/orientation.js',
    'logic/core/browser/game/neon-covenant/reportPages.js',
    'logic/core/browser/game/neon-covenant/forecast.js',
    'logic/core/browser/game/neon-covenant/scenarios.js',
    'logic/boundary/browser/game/neon-covenant/evaluation.js',
    'logic/boundary/browser/game/neon-covenant/contracts.js',
    'logic/boundary/browser/game/neon-covenant/operations.js',
    'logic/boundary/browser/game/neon-covenant/planning.js',
    'logic/boundary/browser/game/neon-covenant/personnel.js',
    'logic/boundary/browser/game/neon-covenant/incidents.js',
    'logic/boundary/browser/game/neon-covenant/scenarios.js',
    'logic/boundary/browser/game/neon-covenant/research.js',
    'logic/boundary/browser/game/neon-covenant/distress.js',
    'logic/boundary/browser/game/neon-covenant/campaign.js',
    'logic/core/browser/game/neon-covenant/relationshipContent.js',
    'logic/core/browser/game/neon-covenant/operationsContent.js',
    'logic/core/browser/game/neon-covenant/evaluationContent.js',
    'logic/boundary/browser/chat-controller.js',
    'logic/core/browser/chat-failure.js',
    'logic/core/browser/beta.js',
    'logic/core/browser/statsTopStories.js',
    'logic/core/browser/canvasShapes.js',
    'logic/boundary/capabilities/index.js',
    'logic/boundary/browser/toys/2026-07-04/jsonCanonicalizer.js',
    'logic/core/browser/toys/2026-05-28/memoryResult.js',
    'logic/boundary/browser/section-input.js',
    'browser/section-setters.js',
  ];
  for (const sharedFile of [
    ...sectionModules,
    'logic/boundary/cloud/database-id.js',
    'logic/core/cloud/billing/dendrite-charge-policy.js',
    'logic/boundary/cloud/observation-window.js',
    'logic/core/cloud/author-response.js',
    'logic/boundary/cloud/idempotency-key.js',
    'logic/boundary/cloud/credit-balance.js',
    'logic/core/cloud/production-origins.js',
    'logic/boundary/cloud/cors-config.js',
    'logic/core/cloud/observation-time.js',
  ]) {
    const sharedCopies = effects.copies.filter(([source]) =>
      source.endsWith(sharedFile)
    );
    const expectedCopies = effects.copies
      .filter(([source]) => source.endsWith(sessionConfig))
      .filter(([, target]) => !target.includes('/cloud/realtime-call/logic/'))
      .map(([, target]) => [
        `/reference/src/${sharedFile}`,
        target.replace(sessionConfig, sharedFile),
      ]);
    if (sectionModules.includes(sharedFile))
      expectedCopies.push([
        `/reference/src/${sharedFile}`,
        `/reference/infra/${sharedFile}`,
      ]);
    expect(sharedCopies).toHaveLength(
      sectionModules.includes(sharedFile) ? 28 : 27
    );
    expect(sharedCopies).toEqual(expectedCopies);
    effects.copies = effects.copies.filter(
      ([source]) => !source.endsWith(sharedFile)
    );
  }
}

it.each([0, 1, 2])(
  'preserves the complete immutable deployment effects with only the explicit WGS84, heat-pump, process, Realtime, billing and cloud forwarding deltas, scenario %s',
  async index => {
    expect(baseline.baseline).toBe('bde25b950cf237a1e0b65a4e4a6d2e7ef0f8e2b1');
    expect(baseline.sourceSha256).toBe(
      'a650a9920470dd785a1d7d6fd4f4ad64eb51603225303aa82a455f2d21c9ede2'
    );
    const scenario = baseline.scenarios[index];
    const effects = await observeCloudCopyEffects(
      createCopyCloudHandle,
      scenario.payload
    );
    projectSharedLogic(effects);
    projectRetiredCloudHelpers(effects);
    projectCreditCopies(effects);
    const database = 'core/cloud/get-api-key-credit-v2/create-db.js';
    expect(effects.copies.some(([source]) => source.endsWith(database))).toBe(
      false
    );
    // Restore the three historical factory copies before checking the pinned digest.
    for (const [position, target] of [
      [336, 'core/cloud/get-api-key-credit'],
      [338, 'cloud-functions/get-api-key-credit'],
      [348, 'cloud-functions/get-api-key-credit-v2'],
    ]) {
      effects.copies.splice(position, 0, [
        `/reference/src/${database}`,
        `/reference/infra/${target}/create-db.js`,
      ]);
    }
    projectRetiredUtilities(effects, index);
    expect(effects.reads.splice(-55, 1)).toEqual([
      [
        '/reference/infra/cloud-functions/payment-webhook/startup-effect-adapter.js',
        'utf8',
      ],
    ]);
    projectAdminEffects(effects, index);
    expect(effects.copies.slice(-7)).toEqual(wgs84Copies);
    const heatPumpCopies = heatPumpAssets.map(([source, target]) => [
      `/reference/src/${source}`,
      `${destination}${target}`,
    ]);
    expect(effects.copies.slice(-7 - heatPumpCopies.length, -7)).toEqual(
      heatPumpCopies
    );
    const copies = effects.copies.slice(0, -7 - heatPumpCopies.length);
    expect(copies.splice(-2)).toEqual(
      ['search-config.js', 'timing.js'].map(file => {
        const asset = `logic/core/object-minute-rental-search/${file}`;
        return [`/reference/src/${asset}`, destination + asset];
      })
    );
    const urlPath = 'logic/boundary/error-reporting/url.js';
    for (const root of ['infra', 'infra/cloud-functions/errors']) {
      const expected = [
        `/reference/src/${urlPath}`,
        `/reference/${root}/${urlPath}`,
      ];
      const position = copies.findIndex(([, target]) => target === expected[1]);
      expect(copies[position]).toEqual(expected);
      copies[position] = [
        '/reference/src/core/error-reporting.js',
        `/reference/${root}/core/error-reporting.js`,
      ];
    }
    const retired = [
      'get-api-key-credit',
      'get-api-key-credit-v2',
      'submit-new-story',
      'submit-new-page',
      'render-contents',
      'submit-moderation-rating',
      'generate-stats',
      'render-variant',
    ].map(name => [
      `/reference/src/core/cloud/${name}/common-core.js`,
      `/reference/infra/cloud-functions/${name}/common-core.js`,
    ]);
    for (const pair of retired) expect(copies).not.toContainEqual(pair);
    const webhook = [
      '/reference/src/core/payment-webhook-core.js',
      '/reference/infra/cloud-functions/payment-webhook/core/payment-webhook-core.js',
    ];
    const shared = [
      '/reference/src/core/submit-shared.js',
      '/reference/infra/cloud-functions/get-author-uuid-v2/core/submit-shared.js',
    ];
    expect(copies).not.toContainEqual(webhook);
    expect(copies).not.toContainEqual(shared);
    const utilities = copies.findIndex(
      ([source]) => source === '/reference/src/core/cloud/submit-shared.js'
    );
    expect(utilities).toBeGreaterThan(-1);
    copies.splice(utilities, 0, webhook, ...retired);
    copies.push(shared);
    const helperReads = effects.copies
      .filter(
        ([source, target]) =>
          source === '/reference/src/core/index.js' &&
          target.endsWith('/core/index.js') &&
          target.startsWith('/reference/infra/cloud-functions/')
      )
      .flatMap(([, target]) =>
        ['auth-helpers.js', 'submit-shared.js'].map(file => [
          target.replace('core/index.js', file),
          'utf8',
        ])
      );
    expect(helperReads).toHaveLength(54);
    expect(effects.reads.slice(-helperReads.length)).toEqual(helperReads);
    const normalized = {
      ...effects,
      reads: effects.reads.slice(0, -helperReads.length),
      directories: effects.directories.flatMap((dir, i, dirs) =>
        dir === '/reference/src/core/browser' && i !== dirs.length - 1
          ? [dir, '/reference/src/core/build']
          : [dir]
      ),
      copies: [...originalProcessCopies(copies), ...baseline.legacyWgs84Copies],
    };
    expect(summarizeCloudCopyEffects(normalized)).toEqual(scenario.effects);
  }
);

it.each([
  'object-minute-rental-search/firestore.js',
  'realtime-call/cloud/realtime-call/index.js',
])(
  'propagates read failures and ignores absent files for %s',
  async relative => {
    const target = `/repo/infra/cloud-functions/${relative}`;
    const failure = Object.assign(new Error('isolated batch read failure'), {
      code: 'EACCES',
    });
    const run = error =>
      createCopyCloudHandle({
        fileURLToPathFn: () => '/repo/src/build/adapters/copy-cloud.js',
        dirnameFn: path.posix.dirname,
        pathModule: path.posix,
        fsPromisesModule: {
          readdir: async () => [],
          mkdir: async () => undefined,
          copyFile: async () => undefined,
          writeFile: async () => undefined,
          readFile: async file => {
            if (file === target) throw error;
            return '';
          },
        },
      });
    await expect(run(failure)).rejects.toBe(failure);
    await expect(
      run(Object.assign(new Error('absent'), { code: 'ENOENT' }))
    ).resolves.toBeUndefined();
  }
);

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { parse } from '@babel/parser';
import {
  observeCloudCopyEffects,
  summarizeCloudCopyEffects,
} from './cloud-copy-effects.js';

const baseline =
  process.argv.slice(2).find(argument => !argument.startsWith('--')) ??
  'bde25b950cf237a1e0b65a4e4a6d2e7ef0f8e2b1';
assert.match(baseline, /^[a-f0-9]{40}$/);
const source = execFileSync(
  'git',
  ['show', `${baseline}:src/core/build/copy-cloud.js`],
  { encoding: 'utf8' }
);
const originalFile = new URL(
  '../../../src/core/build/copy-cloud.js',
  import.meta.url
);
/**
 * Keep the historical copy helper paired with its caller. The current helper
 * accepts an injected plan parser that did not exist in this baseline.
 * @param {string} text Original module text.
 * @param {URL} file Historical file location.
 * @returns {string} Native module URL with resolved relative imports.
 */
function baselineModule(text, file) {
  const syntax = parse(text, { sourceType: 'module' });
  const imports = syntax.program.body
    .filter(
      node =>
        [
          'ImportDeclaration',
          'ExportAllDeclaration',
          'ExportNamedDeclaration',
        ].includes(node.type) && node.source
    )
    .map(node => node.source)
    .filter(node => node.value.startsWith('.'))
    .toSorted((left, right) => right.start - left.start);
  let imported = text;
  for (const specifier of imports) {
    imported =
      imported.slice(0, specifier.start) +
      JSON.stringify(resolveOriginal(specifier.value, file)) +
      imported.slice(specifier.end);
  }

  return `data:text/javascript;base64,${Buffer.from(imported).toString('base64')}`;
}

/**
 * @param {string} specifier Relative import.
 * @param {URL} file Module that owns this import.
 * @returns {string} Importable URL.
 */
function resolveOriginal(specifier, file) {
  const url = new URL(specifier, file);
  if (url.href !== new URL('./copy.js', originalFile).href) return url.href;
  const helper = execFileSync(
    'git',
    ['show', `${baseline}:src/core/build/copy.js`],
    { encoding: 'utf8' }
  );
  return baselineModule(helper, url);
}
const original = await import(baselineModule(source, originalFile));
const strings = new Set();
/**
 * Collect original relative import tokens without deriving expected effects from current code.
 * @param {unknown} node Original syntax tree or node field.
 * @returns {void}
 */
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'StringLiteral' && node.value.startsWith('.'))
    strings.add(node.value);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') visit(value);
  }
}
visit(parse(source, { sourceType: 'module' }));
const payloads = [
  '',
  [...strings]
    .sort()
    .map(value => `import '${value}';`)
    .join('\n'),
  "import '../.../commonCore.js';",
];
const scenarios = [];
for (const payload of payloads) {
  const effects = await observeCloudCopyEffects(
    original.createCopyCloudHandle,
    payload
  );
  scenarios.push({
    payload,
    effects: process.argv.includes('--full')
      ? effects
      : summarizeCloudCopyEffects(effects),
  });
}
console.log(
  JSON.stringify(
    {
      baseline,
      sourceSha256: createHash('sha256').update(source).digest('hex'),
      legacyWgs84Copies: [
        [
          '/reference/src/core/wgs84.js',
          '/reference/infra/cloud-functions/object-minute-rental-search/core/wgs84.js',
        ],
        [
          '/reference/src/core/wgs84/index.js',
          '/reference/infra/cloud-functions/object-minute-rental-search/core/wgs84/index.js',
        ],
        [
          '/reference/src/core/wgs84/wgs84.js',
          '/reference/infra/cloud-functions/object-minute-rental-search/core/wgs84/wgs84.js',
        ],
      ],
      scenarios,
    },
    null,
    2
  )
);

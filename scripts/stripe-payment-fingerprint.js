import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path/posix';
import ts from 'typescript';

const commit = execFileSync(
  'git',
  [
    'rev-parse',
    '--verify',
    '--end-of-options',
    `${process.argv[2] ?? 'HEAD'}^{commit}`,
  ],
  { encoding: 'utf8' }
).trim();
const tree = execFileSync('git', ['ls-tree', '-r', '-z', commit], {
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
});
const tracked = new Map(
  tree
    .split('\0')
    .filter(Boolean)
    .map(row => {
      const separator = row.indexOf('\t');
      return [row.slice(separator + 1), row];
    })
);

const paymentEntry =
  /^(?:src\/cloud\/(?:billing|billing-purchase-status|create-checkout-session|payment-webhook|get-api-key-credit-v2|get-author-uuid-v2|openai-chat)\/|infra\/(?:browser\/)?billing)/;
const configuration =
  /^(?:infra\/.*\.tf(?:vars)?(?:\.json)?$|infra\/\.terraform\.lock\.hcl$|src\/cloud\/runtime-deps\/|src\/build\/|vendor\/|package(?:-lock)?\.json$|\.github\/workflows\/gcp-(?:test|prod)\.yml$|scripts\/(?:[^/]*stripe[^/]*\.js|gcp-test-fixture\.js|run-e2e\.js)$|test\/e2e\/(?:cloud\.config\.ts|stripe-real-payment\.spec\.ts|payment-webhook\.spec\.ts)$|docker\/playwright\/)/;
const pending = [...tracked.keys()].filter(
  path => paymentEntry.test(path) || configuration.test(path)
);
const selected = new Set();

while (pending.length > 0) {
  const path = pending.pop();
  if (selected.has(path)) continue;
  selected.add(path);
  if (!/\.[cm]?[jt]sx?$/.test(path)) continue;

  const source = execFileSync('git', ['show', `${commit}:${path}`], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  const script = ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true
  );
  const nodes = [script];
  while (nodes.length > 0) {
    const node = nodes.pop();
    ts.forEachChild(node, child => {
      nodes.push(child);
    });
    let specifier;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier;
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === 'require'))
    ) {
      specifier = node.arguments[0];
    }
    if (
      !specifier ||
      !ts.isStringLiteralLike(specifier) ||
      !specifier.text.startsWith('.')
    )
      continue;
    const target = join(dirname(path), specifier.text);
    const resolved = [
      target,
      target.replace(/^infra\/(core|browser|logic)\//, 'src/$1/'),
      path.startsWith('infra/') ? `src/${target}` : target,
      target.replace(/\.js$/, '.ts'),
      `${target}.js`,
      `${target}/index.js`,
    ].find(candidate => tracked.has(candidate));
    if (resolved) pending.push(resolved);
    else if (!path.startsWith('src/build/') && !path.startsWith('scripts/')) {
      throw new Error(
        `Untracked payment dependency: ${path} → ${specifier.text}`
      );
    }
  }
}

if (!selected.has('src/cloud/create-checkout-session/index.js')) {
  throw new Error('Checkout entry point is missing from the fingerprint.');
}
const fingerprint = createHash('sha256').update('dadeto-stripe-v2\0');
for (const path of [...selected].sort())
  fingerprint.update(`${tracked.get(path)}\0`);
console.log(fingerprint.digest('hex'));

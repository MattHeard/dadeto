import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const project = 'irien-465710';
const account = id => 'serviceAccount:' + id + '@' + project + '.iam.gserviceaccount.com';
const shared = account('sa-prod-cfrt');
const accessor = 'roles/secretmanager.secretAccessor';

function metadata(args) {
  return JSON.parse(execFileSync('gcloud', [...args, '--project=' + project, '--format=json'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }));
}

// Compare known runtime identities across IAM allow policies. Treat groups
// as unresolved because their membership is outside this project's scope.
export function runtimeAccessMatches(response, component, sharedGrant) {
  const analysis = response.mainAnalysis;
  if (!response.fullyExplored || !analysis?.fullyExplored || sharedGrant === null) return false;
  const identities = new Set();
  for (const result of analysis.analysisResults ?? []) {
    if (!result.fullyExplored || !result.identityList?.identities?.length) return false;
    for (const { name } of result.identityList.identities) {
      if (!name || /^(group:|domain:|allUsers|allAuthenticatedUsers|principalSet:)/.test(name)) return false;
      identities.add(name);
    }
  }
  if (identities.has(shared) !== sharedGrant) return false;
  return ['reads', 'checkout', 'refunds', 'audit', 'webhook', 'readiness'].every(
    id => identities.has(account('dadeto-prod-' + id)) === (id === component)
  );
}

// Report only fixed labels, version numbers and counts. Do not fetch payloads.
export function checkBillingGrants(read = metadata) {
  const results = [];
  for (const [component, suffix, pin] of [
    ['webhook', 'webhook-secret', '2'],
    ['readiness', 'readiness-key', '1'],
    ['audit', 'audit-key', '1'],
    ['checkout', 'checkout-key', '1'],
    ['refunds', 'refunds-key', '1'],
    ['legacy', 'secret-key', '2'],
  ]) {
    const secret = 'dadeto-stripe-' + suffix + '-prod';
    const expected = account('dadeto-prod-' + component);
    const result = { component, pin, enabled: null, direct: null, shared: null, other: null, policyMatch: false };
    results.push(result);
    try {
      const version = read(['secrets', 'versions', 'describe', pin, '--secret=' + secret]);
      result.enabled = version.state === 'ENABLED';
    } catch { /* Missing metadata remains unknown. */ }
    try {
      const { bindings = [] } = read(['secrets', 'get-iam-policy', secret]);
      const grants = bindings.filter(binding => binding.role === accessor);
      result.direct = grants.some(b => !b.condition && b.members.includes(expected));
      const members = new Set(grants.flatMap(b => b.members));
      result.shared = members.has(shared);
      members.delete(shared);
      if (component !== 'legacy') members.delete(expected);
      result.other = members.size;
    } catch { /* Do not log gcloud error bodies or policy data. */ }
    try {
      const response = read(['asset', 'analyze-iam-policy', '--show-response',
        '--full-resource-name=//secretmanager.googleapis.com/projects/848377461162/secrets/' + secret,
        '--permissions=secretmanager.versions.access']);
      result.policyMatch = runtimeAccessMatches(response, component, result.shared);
      result.analysis = response.fullyExplored && response.mainAnalysis?.fullyExplored
        ? 'complete' : 'partial';
    } catch (error) {
      // Classify CLI failures locally. Never emit stderr or caller identities.
      const detail = String(error.stderr);
      result.analysis = /PERMISSION_DENIED|does not have permission|not authorized/i.test(detail)
        ? 'denied' : 'unavailable';
    }
  }
  return results;
}

export function readyForMigration(row) {
  if (row.component === 'legacy') return row.other === 0 && row.shared !== null;
  return row.enabled && row.direct && row.other === 0 &&
    (row.component === 'webhook' || row.shared === false);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = checkBillingGrants();
  console.table(rows);
  console.log('policyMatch compares project IAM analysis for billing and shared runtimes with direct grants. False includes incomplete analysis.');
  if (!rows.every(row => readyForMigration(row) && row.policyMatch)) process.exitCode = 1;
}

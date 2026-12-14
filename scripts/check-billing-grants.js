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
    const result = { component, pin, enabled: null, direct: null, shared: null, other: null };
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
  console.log('Direct Secret Accessor bindings only. Check inherited and custom roles separately.');
  if (!rows.every(readyForMigration)) process.exitCode = 1;
}

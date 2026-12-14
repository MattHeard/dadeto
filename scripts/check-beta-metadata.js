import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const project = 'projects/irien-465710';
const database = 'production-restore-2026-07-01-08-59';
const token = execFileSync('gcloud', ['auth', 'print-access-token'], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
}).trim();

async function get(service, path) {
  const response = await fetch('https://' + service + '.googleapis.com/' + path, {
    headers: { Authorization: 'Bearer ' + token },
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

async function verify(label, check) {
  let status;
  try {
    status = await check() ? 'PASS' : 'MISMATCH';
  } catch (error) {
    status = /^\d{3}$/.test(error.message) ? 'HTTP ' + error.message : 'UNKNOWN';
  }
  console.log(label, status);
  if (status !== 'PASS') process.exitCode = 1;
}

await verify('Production database release matches reviewed rules', async () => {
  const path = '/releases/cloud.firestore/' + database;
  let pageToken = '';
  let release;
  do {
    const page = await get('firebaserules', 'v1/' + project +
      '/releases?pageSize=100&pageToken=' + encodeURIComponent(pageToken));
    release = page.releases?.find(item => item.name.endsWith(path));
    pageToken = page.nextPageToken;
  } while (!release && pageToken);
  if (!release) {
    console.log('Named production database absent from Firebase rules release inventory');
    return false;
  }
  console.log('Named production database has a Firebase rules release');
  if (![project, 'projects/848377461162'].some(id => release.rulesetName?.startsWith(id + '/rulesets/'))) return false;
  const { source } = await get('firebaserules', 'v1/' + release.rulesetName);
  return source.files.length === 1 &&
    source.files[0].content === readFileSync('infra/rules/production.rules', 'utf8');
});

await verify('Both enabled alerts route to the configured operator email', async () => {
  const base = 'v3/' + project + '/';
  const page = await get('monitoring', base + 'alertPolicies?pageSize=100');
  if (page.nextPageToken) return false;
  function channel(name) {
    const matches = page.alertPolicies.filter(p => p.displayName === name);
    const [policy] = matches;
    if (matches.length !== 1 || !policy.enabled || policy.notificationChannels?.length !== 1) return null;
    return policy.notificationChannels[0];
  }
  const alert = channel('Production Cloud Function errors');
  const missing = 'Production billing audit missing for 45 minutes';
  if (!alert || alert !== channel(missing)) return false;
  const policy = page.alertPolicies.find(p => p.displayName === missing);
  const absence = policy.conditions[0].conditionAbsent;
  if (absence?.duration !== '2700s' || !absence.filter.includes('prod-billing-audit') ||
      !absence.filter.includes('2xx')) return false;
  const destination = await get('monitoring', 'v3/' + alert);
  return destination.type === 'email' && destination.enabled &&
    destination.verificationStatus !== 'UNVERIFIED' &&
    Boolean(process.env.ALERT_EMAIL?.trim()) &&
    destination.labels.email_address === process.env.ALERT_EMAIL.trim();
});

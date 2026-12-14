import {
  checkBillingGrants,
  readyForMigration,
  runtimeAccessMatches,
} from '../../scripts/check-billing-grants.js';

const role = 'roles/secretmanager.secretAccessor';
const suffix = '@irien-465710.iam.gserviceaccount.com';
const principal = `serviceAccount:dadeto-prod-audit${suffix}`;
const shared = `serviceAccount:sa-prod-cfrt${suffix}`;

it('uses metadata only and rejects a disabled pin, conditional or excess grants', () => {
  const calls = [];
  const rows = checkBillingGrants(args => {
    calls.push(args.slice(0, 3).join(' '));
    if (args[1] === 'versions') return { state: 'ENABLED' };
    return { bindings: [{ role, members: [principal] }] };
  });
  const audit = rows.find(row => row.component === 'audit');
  expect(readyForMigration(audit)).toBe(true);
  expect(readyForMigration({ ...audit, enabled: false })).toBe(false);
  expect(readyForMigration({ ...audit, shared: true })).toBe(false);
  expect(readyForMigration({ ...audit, other: 1 })).toBe(false);
  expect(calls).toHaveLength(18);
  for (const call of calls) {
    if (call === 'asset analyze-iam-policy --show-response') continue;
    expect(call).toMatch(
      /^secrets (versions describe$|get-iam-policy dadeto-stripe-)/
    );
  }
  const conditional = checkBillingGrants(() => ({
    state: 'ENABLED',
    bindings: [{ role, members: [principal, shared], condition: {} }],
  }));
  expect(conditional.find(row => row.component === 'audit')).toMatchObject({
    direct: false,
    shared: true,
    other: 0,
  });
});

it('fails closed without disclosing error details', () => {
  const rows = checkBillingGrants(() => {
    throw new Error('private');
  });
  expect(rows.some(readyForMigration)).toBe(false);
  expect(JSON.stringify(rows)).not.toContain('private');
});

it('requires complete policy analysis matching the runtime identities', () => {
  const response = (...names) => ({
    fullyExplored: true,
    mainAnalysis: {
      fullyExplored: true,
      analysisResults: [
        {
          fullyExplored: true,
          identityList: { identities: names.map(name => ({ name })) },
        },
      ],
    },
  });
  const matches = data => runtimeAccessMatches(data, 'audit', false);
  expect(matches(response(principal))).toBe(true);
  expect(matches(response(principal, shared))).toBe(false);
  expect(matches(response(principal, 'group:unknown'))).toBe(false);
  expect(
    matches(response(principal, `serviceAccount:dadeto-prod-reads${suffix}`))
  ).toBe(false);
  expect(matches(response(shared))).toBe(false);
  expect(matches({})).toBe(false);
  expect(matches({ ...response(principal), fullyExplored: false })).toBe(false);
  expect(runtimeAccessMatches(response(shared), 'legacy', true)).toBe(true);
});

it('distinguishes IAM denials without exposing the caller', () => {
  const rows = checkBillingGrants(() => {
    throw Object.assign(new Error(), { stderr: 'PERMISSION_DENIED private' });
  });
  expect(rows.every(row => row.analysis === 'denied')).toBe(true);
  expect(JSON.stringify(rows)).not.toContain('private');
});

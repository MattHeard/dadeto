import {
  checkBillingGrants,
  readyForMigration,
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
  expect(calls).toHaveLength(12);
  for (const call of calls) {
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

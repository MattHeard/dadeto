import { readFile } from 'node:fs/promises';

import { expect, it } from '@jest/globals';

it('replaces Monitoring Editor while preserving channel and alert management', async () => {
  const main = await readFile('infra/main.tf', 'utf8');
  const monitoring = await readFile('infra/monitoring.tf', 'utf8');
  expect(main + monitoring).not.toMatch(
    /roles\/(monitoring\.editor|logging\.configWriter|iam\.roleAdmin)"/u
  );
  expect(main).toMatch(
    /monitoring_channel_editor\s*=\s*"roles\/monitoring\.notificationChannelEditor"/u
  );
  expect(monitoring).toContain(
    'google_project_iam_member.terraform_service_account_roles["monitoring_editor"]'
  );
  expect(monitoring).toContain(
    'to   = google_project_iam_member.terraform_alert_policy_editor[0]'
  );
  const grant = monitoring
    .split(
      'resource "google_project_iam_member" "terraform_alert_policy_editor"'
    )[1]
    .split('\n}')[0];
  expect(grant).toContain('local.manage_project_level_resources ? 1 : 0');
  expect(grant).toContain('"roles/monitoring.alertPolicyEditor"');
  expect(grant).toContain('local.terraform_service_account_member');
  expect(grant).toContain('create_before_destroy = true');
});

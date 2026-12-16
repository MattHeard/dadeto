import { readFile } from 'node:fs/promises';

describe('billing feature flag infrastructure', () => {
  it('defaults billing off and injects the explicit setting into cloud functions', async () => {
    const [variables, main] = await Promise.all([
      readFile('infra/variables.tf', 'utf8'),
      readFile('infra/main.tf', 'utf8'),
    ]);

    expect(variables).toMatch(
      /variable "billing_enabled"\s*\{[^}]*default\s*=\s*false/s
    );
    expect(main).toContain(
      'BILLING_ENABLED      = tostring(var.billing_enabled)'
    );
  });
});

describe('limited beta billing boundaries', () => {
  it('keeps API charging independent of purchase approval', async () => {
    const variables = await readFile('infra/variables.tf', 'utf8');
    const workflow = await readFile('.github/workflows/gcp-prod.yml', 'utf8');
    for (const flag of [
      'dendrite_usage_charging_enabled',
      'get_author_uuid_v2_billing_enabled',
      'openai_chat_enabled',
    ]) {
      const block = variables.split(`variable "${flag}" {`)[1];
      expect(block.split('}')[0]).toMatch(/default\s*=\s*false\b/);
      if (flag === 'dendrite_usage_charging_enabled') {
        expect(workflow).toContain(
          "TF_VAR_dendrite_usage_charging_enabled: ${{ vars.PROD_DENDRITE_USAGE_ENABLED || 'false' }}"
        );
      } else {
        expect(workflow).not.toContain(`TF_VAR_${flag}`);
      }
    }
    expect(workflow).toContain("vars.PROD_BILLING_ENABLED || 'false'");
  });

  it('only declares client paths for public story and profile data', async () => {
    const rules = await readFile('infra/rules/firestore.rules', 'utf8');
    const paths = Array.from(rules.matchAll(/\bmatch\s+(\/\S+)/g), m => m[1]);
    expect(paths).toEqual([
      '/databases/{db}/documents',
      '/storyStats/{storyId}',
      '/users/{userId}',
      '/stories/{storyId}',
      '/pages/{pageId}',
      '/variants/{variantId}',
      '/options/{optionId}',
      '/moderationRatings/{moderatorId}',
    ]);
    const database = rules.split('/databases/{db}/documents {')[1];
    expect(database.split('match /storyStats')[0]).not.toMatch(/\ballow\b/);
  });

  it('restricts audit invocation to the scheduler and keeps settlement separate', async () => {
    const audit = await readFile('infra/billing-audit.tf', 'utf8');
    expect(audit).toMatch(/entry_point\s*=\s*"audit"/);
    expect(audit).toMatch(/role\s*=\s*"roles\/run.invoker"/);
    expect(audit).toMatch(
      /member\s*=\s*google_service_account\.dendrite_price_scheduler\[0\]\.member/
    );
    expect(audit).not.toMatch(
      /allUsers|allAuthenticatedUsers|var\.billing_enabled/
    );
    const billing = await readFile('infra/functions-billing.tf', 'utf8');
    expect(billing).toMatch(
      /entry_point\s*=\s*local\.split_refunds \? "offers" : "handle"/
    );
    expect(billing).not.toContain('var.billing_enabled');
  });
});

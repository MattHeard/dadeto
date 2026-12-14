import { readFileSync } from 'node:fs';

describe('gcp-prod workflow database selection', () => {
  it('targets the named production Firestore database explicitly', () => {
    const source = readFileSync('.github/workflows/gcp-prod.yml', 'utf8');

    expect(source).toContain(
      'TF_VAR_database_id: production-restore-2026-07-01-08-59'
    );
    expect(source).toContain(
      "TF_VAR_create_default_firestore_database: 'false'"
    );
    expect(source).toContain(
      "TF_VAR_billing_enabled: ${{ vars.PROD_BILLING_ENABLED || 'false' }}"
    );
  });

  it('pins production to explicit Stripe secret versions', () => {
    const source = readFileSync('.github/workflows/gcp-prod.yml', 'utf8');

    expect(source).toContain(
      `TF_VAR_billing_runtime_versions: '{"readiness":1,"webhook":2,"audit":1}'`
    );
    const rollout = JSON.parse(
      readFileSync('infra/billing.auto.tfvars.json', 'utf8')
    );
    expect(rollout).toEqual({
      ['retire_shared_stripe_access']: true,
      ['billing_runtime_versions']: {
        readiness: 1,
        webhook: 2,
        audit: 1,
        checkout: 1,
        refunds: 1,
      },
    });
    expect(source).toContain("TF_VAR_stripe_secret_key_version: '2'");
    expect(source).toContain("TF_VAR_stripe_webhook_secret_version: '2'");
  });

  it('imports the production single-field index into Terraform state', () => {
    const source = readFileSync('.github/workflows/gcp-prod.yml', 'utf8');

    expect(source).toContain(
      'google_firestore_field.variants_tree_weights_dirty[0]'
    );
    expect(source).toContain(
      '/collectionGroups/variants/fields/targetTreeWeightsDirty'
    );
  });

  it('does not publish a duplicate endpoint artifact or request writable Actions permissions', () => {
    const source = readFileSync('.github/workflows/gcp-prod.yml', 'utf8');

    expect(source).not.toContain('object-minute-rental-search-url');
    expect(source).not.toContain('actions/upload-artifact@v4');
    expect(source).not.toContain('actions: write');
    expect(source).not.toContain(
      'gh variable set OBJECT_MINUTE_RENTAL_SEARCH_URL'
    );
  });

  it('requires exact-commit release evidence before production Terraform', async () => {
    const source = readFileSync('.github/workflows/gcp-prod.yml', 'utf8');

    expect(source).toContain("workflows: ['gcp-test', 'Full Check']");
    expect(source).toContain(
      "github.event.workflow_run.conclusion == 'success'"
    );
    expect(source).toContain(
      "['schedule', 'workflow_dispatch'].includes(run.event)"
    );
    expect(source).toContain('workflow_dispatch:');
    expect(source).toContain("job.name === 'release_evidence'");
    expect(source).toContain('run.head_sha !== sha');
    expect(source).toContain('ref: ${{ needs.release_gate.outputs.sha }}');
    expect(source).toContain("workflow_id: 'check.yml'");
    expect(source).toContain("check.event === 'push'");
    expect(source).toContain('queue: max');
    expect(source).toContain(
      'git merge-base --is-ancestor "$deployed" "$candidate"'
    );
    expect(source).not.toContain('get-author-uuid-v2-deployment');
    expect(source).not.toContain('smoke deployment metadata');
    expect(source).not.toContain('id-token: write');
  });

  it('requires explicit apply success before skipping a retry of the same commit', () => {
    const source = readFileSync('.github/workflows/gcp-prod.yml', 'utf8');

    expect(source).toContain('if [[ "$candidate" == "$recorded" ]]; then');
    expect(source).toContain('select(.context == "dadeto/gcp-prod-apply")');
    expect(source).toContain('if ! grep -Fxq success');
    expect(source).toContain(
      "name: Publish successful apply status\n        if: steps.terraform_apply.outcome == 'success'"
    );
  });

  it('captures GCP registry evidence only after the default-branch apply succeeds', () => {
    const source = readFileSync('.github/workflows/gcp-prod.yml', 'utf8');
    const applyIndex = source.indexOf('id: terraform_apply');
    const completionTimeIndex = source.indexOf(
      'name: Record Terraform Apply completion time'
    );
    const captureIndex = source.indexOf(
      'name: Capture GCP production endpoint registry evidence'
    );
    const uploadIndex = source.indexOf(
      'name: Upload GCP production endpoint registry evidence'
    );

    expect(applyIndex).toBeGreaterThan(-1);
    expect(completionTimeIndex).toBeGreaterThan(applyIndex);
    expect(captureIndex).toBeGreaterThan(completionTimeIndex);
    expect(uploadIndex).toBeGreaterThan(captureIndex);
    expect(source).toContain(
      'TERRAFORM_APPLY_OUTCOME: ${{ steps.terraform_apply.outcome }}'
    );
    expect(source).toContain(
      'TERRAFORM_APPLY_COMPLETED_AT: ${{ steps.terraform_apply_completed_at.outputs.completed_at }}'
    );
    expect(source).toContain(
      'github.event.workflow_run.head_branch == github.event.repository.default_branch'
    );
    expect(source).toContain(
      'github.ref_name == github.event.repository.default_branch'
    );
    expect(source).toContain(
      'FUNCTION_ENDPOINT_REGISTRY_URL="$(terraform output -raw function_endpoint_registry_url)"'
    );
    expect(source).toContain(
      'node ../.github/scripts/write-gcp-function-endpoint-registry-evidence.js'
    );
    expect(source).toContain(
      "if: steps.registry_evidence.outcome == 'success'"
    );
    expect(source).toContain('name: gcp-function-endpoint-registry-evidence');
    expect(source).toContain('if-no-files-found: error');
    expect(source).toContain('retention-days: 90');
  });
});

describe('production release gate decisions', () => {
  const repository = {
    ['default_branch']: 'main',
    ['full_name']: 'MattHeard/dadeto',
  };
  const path = '.github/workflows/gcp-test.yml';
  const upstream = {
    id: 1,
    ['head_sha']: 'older',
    ['head_branch']: 'main',
    ['head_repository']: repository,
    path,
    ['run_attempt']: 1,
    event: 'workflow_dispatch',
    conclusion: 'success',
  };

  /**
   *
   * @param {{testOnly?: boolean, newerHasCi?: boolean}} root0 Mocked run conditions.
   * @param {boolean} [root0.testOnly] Whether the upstream run is diagnostic.
   * @param {boolean} [root0.newerHasCi] Whether the newer candidate passed CI.
   * @returns {Promise<object>} Values published by the release gate.
   */
  function evaluate({ testOnly = false, newerHasCi = true } = {}) {
    const source = readFileSync('.github/workflows/gcp-prod.yml', 'utf8');
    const script = source
      .split('          script: |\n')[1]
      .split('\n  terraform:')[0];
    const AsyncFunction = Object.getPrototypeOf(
      async function () {}
    ).constructor;
    const run = new AsyncFunction('github', 'context', 'core', script);
    const outputs = {};
    const jobs = [
      { name: 'release_evidence', conclusion: 'success' },
      {
        name: 'terraform',
        conclusion: 'success',
        steps: [
          {
            name: 'Run Playwright job (print describe on failure)',
            conclusion: 'success',
          },
        ],
      },
    ];
    const actions = {
      listJobsForWorkflowRunAttempt: 'jobs',
      listWorkflowRuns: async options => ({
        data: {
          ['workflow_runs']:
            options.head_sha === 'older' || newerHasCi
              ? [{ ...upstream, ['head_sha']: options.head_sha, event: 'push' }]
              : [],
        },
      }),
    };
    const github = {
      rest: { actions, repos: { compareCommits: 'compare' } },
      async paginate(method, options) {
        const id = options.run_id;
        const sha = options.head_sha;
        if (method === 'compare') return [{ commits: [{ sha: 'newer' }] }];
        if (method === 'jobs') return testOnly && id === 1 ? [] : jobs;
        return [
          { ...upstream, ['head_sha']: sha, id: sha === 'older' ? 1 : 2 },
        ];
      },
    };
    const core = {
      notice() {},
      setOutput(key, value) {
        outputs[key] = value;
      },
    };

    return run(
      github,
      { payload: { repository, ['workflow_run']: upstream } },
      core
    ).then(() => outputs);
  }

  it('chooses the newest commit with both GCP evidence and Full Check', async () => {
    await expect(evaluate()).resolves.toEqual({ sha: 'newer' });
    await expect(evaluate({ newerHasCi: false })).resolves.toEqual({
      sha: 'older',
    });
  });

  it('skips deployment from a test-only completion even with eligible commits available', async () => {
    await expect(evaluate({ testOnly: true })).resolves.toEqual({});
  });
});

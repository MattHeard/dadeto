# GCP function runtime deployment failure

The scheduled gcp-test run 46234724464 failed during Terraform Apply because first-generation Cloud Functions rejected nodejs20 with DEPLOYS_NOT_ALLOWED. Google decommissioned that runtime on 2026-10-30. The shared cloud_functions_runtime default in infra/variables.tf still selected it, while second-generation functions already selected nodejs22.

Update the shared default to nodejs22, which supports both generations. Validate with npm run check, npm run build:cloud, and a manually dispatched gcp-test on the repair branch. Keep deployment success separate from application health; this repair does not explain production checkout 503s.

Runtime lifecycle reference: https://docs.cloud.google.com/functions/docs/runtime-support

Owner and validation evidence: dadeto-0yjw. When deployment creation fails, inspect the first Terraform error before interpreting missing Playwright reports as a test failure.

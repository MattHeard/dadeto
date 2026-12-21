# Infrastructure Code

This directory houses Terraform configurations and related resources for deploying cloud infrastructure.

The configuration provisions two Google Cloud Storage buckets, one for static
files and another for Cloud Functions source archives, and creates a
Firestore database. The Terraform service account is granted the
`roles/datastore.user` role so it can manage Firestore resources, the
`roles/cloudfunctions.developer` role so it can create and manage Cloud
Functions, and the `roles/cloudfunctions.admin` role so it can set Cloud
Functions IAM policy. A separate compute service account is created for running
Cloud Functions, and the Terraform service account is allowed to
impersonate this runtime account. The `infra/cloud-functions/get-api-key-credit` directory contains the code
for a Google Cloud Function that returns the credit associated with a given API
key. The
Cloud Functions API is enabled via a `google_project_service` resource, and the
Cloud Build API is also enabled so that functions can be built from source.
Resources for this function live in `main.tf` and all input variables are
declared in `variables.tf`.

Terraform creates a Firebase ruleset from `rules/firestore.rules` in
`dendrite-firestore.tf`. It does not publish that ruleset to a database.
The separate backend-only policy in `rules/production.rules` is deployed
by the manual production Firestore rules workflow.
Verify the named production release using the Verify beta launch metadata
workflow before arming purchases. If absent, review the intended client
access model before publishing any rules. The file allows public creates
in several story collections. Supply `database_id` (defaults to
`"(default)"`) to point indexes and Cloud Functions triggers at an
alternate Firestore database when deploying additional environments inside the
same GCP project. If the default database already exists, disable
`create_default_firestore_database` (defaults to `true`) so Terraform skips the
singleton creation while continuing to manage rules and indexes. The generated
`firebase_web_app_config` output now includes the selected `databaseId` and the
per-environment Identity Platform tenant so that client and backend runtimes can
connect to the correct datastore without manual configuration.

Production uses a named Firestore database instead of the shared `(default)`
database. The production workflow sets `database_id` to `production`, while
`t-*` test runs continue to use their generated per-run database ids.

Identity Platform supports multi-environment isolation via tenants. Terraform
creates one tenant per `environment`, exposes it as the
`identity_platform_tenant` output, and enables Google Sign-In within that
tenant. Customize the allowed callback domains with
`identity_platform_authorized_domains`. Project-scoped services such as API
enablement, the global Identity Platform configuration, and shared IAM bindings
are guarded by the `project_level_environment` variable. Only the environment
that matches this value (default `"prod"`) manages those singleton resources,
letting other environments create their own per-env assets without fighting
over project-level state. The Terraform `environment` input is required and
must be set explicitly to either `prod` or `t-*`.

## Production monitoring permissions

The deployment account manages alert policies and notification channels. A
log-based policy also needs [Cloud Logging notification rule permissions](https://docs.cloud.google.com/logging/docs/alerting/log-based-alerts).
An administrator manages that custom role and its single binding separately
so the deployer needs no custom role administration.

Before the first production rollout, use an administrator session with the
repository-pinned Terraform version. Set `PROJECT_ID` to the production project
and `ADMIN_STATE_BUCKET` to an administrator-controlled GCS state bucket.
The bootstrap has its own state prefix. Keep the saved plan private.

```sh
cd infra/bootstrap/monitoring-notifications
terraform init -lockfile=readonly -backend-config="bucket=${ADMIN_STATE_BUCKET:?}"
terraform plan -var="project_id=${PROJECT_ID:?}" -out=notification.tfplan
terraform show notification.tfplan
```

Check for just the five notification rule permissions and one grant to the
project's Terraform account. Apply the reviewed plan with
`terraform apply notification.tfplan`. Reuse the same bucket for future changes.
The standard production workflow does not run this bootstrap.

In the production plan, check that AlertPolicy Editor replaces Monitoring
Editor with creation first, and Notification Channel Editor stays in place.
Verify both policies and the email channel after apply. To roll back, restore
the previous project grant before removing the narrower grant. Keep the
notification rule permissions while the log-based policy is managed.

With `environment` set to `prod` and `production_alert_email` configured,
Terraform manages alerts for production function and Cloud Run error logs
and missing successful billing audits. The production workflow supplies
the recipient from `PRODUCTION_ALERT_EMAIL`.

The `object-minute-rental-search` Cloud Function is a read-only adapter around
the object-minute rental search core. It accepts search text plus a possession
context. Three Firestore write triggers maintain one projection record per
`runner_assignments` document when its assignment, segment, or either
spacetime point changes. Each refresh reads current source documents
transactionally, so out-of-order events converge and deleted or incomplete
sources remove stale query records. Trigger failures are retried by Cloud
Functions.

After the triggers are deployed, seed records that predate them by running
`PROJECT_ID=... DATABASE_ID=... node scripts/backfill-runner-commitment-projections.js`
with Application Default Credentials authorized for the Firestore database.
The backfill is idempotent and scans assignments in document-ID pages. The
search function keeps reading canonical source records by default. Set
`enable_runner_commitment_projection` to `true` only after the triggers are
deployed and the backfill completes; the indexed reader then performs one
`personId == runnerId` query and does not load segments or points.

Terraform materializes the wider append-only POC collection set with schema
marker documents. Neither the search function nor the projection writes
assignments or reservations.

## Cloud Function sources

Run `npm run build:cloud` before applying Terraform so that the generated Cloud Function directories under `infra/cloud-functions/` and the supporting admin scripts in `infra/*.js` are present. The CI workflows run this command automatically before Terraform steps.

### Canonical production function endpoint registry

Terraform defines a versioned `function-endpoints.json` manifest in a dedicated
production-only GCS bucket. Its initial keys use deployed resource attributes
for `objectMinuteRentalSearch` and `getAuthorUuidV2`; Terraform does not infer
function URLs from names. The bucket grants anonymous object read, enables
uniform bucket-level access, has no application runtime writer, and the object
uses `Content-Type: application/json` and `Cache-Control: no-store`.

The bucket name can be set with
`function_endpoint_registry_bucket_name`; by default it is
`<project-id>-function-endpoints`. Terraform exposes the stable public URL as
`function_endpoint_registry_url` for production and returns `null` in `t-*`
environments. The manifest is not yet used by the Netlify build: first apply
the production Terraform configuration and verify the public HTTPS document
before changing a consumer. Production applies and live reads require explicit
authorization.

### Temporary static rental search endpoint handoff

After Terraform applies, the `gcp-prod` workflow validates the function URL as HTTPS and stores it in the run-scoped `object-minute-rental-search-url` artifact (`endpoint.txt`, retained for 90 days). The Netlify production workflow uses that artifact for both push-triggered and manually dispatched deployments. Pushes select the latest successful `gcp-prod` run on `main`; manual dispatch can pin a specific run ID:

```sh
gh run list --workflow gcp-prod.yml --status success --limit 5
gh workflow run netlify-prod.yml --repo MattHeard/dadeto \
  -f gcp_prod_run_id=<gcp-prod-run-id>
```

This is a temporary transition path until the canonical GCS registry has been verified in production and the Netlify consumer is migrated. Before building, the workflow verifies that the selected run belongs to this repository, is a completed successful `gcp-prod` run on `main`, and contains a non-empty HTTPS endpoint artifact. The workflow token only needs Actions and contents read access; it does not read or write a repository endpoint variable. Local site builds continue to use the simulator route.

## Remote State

Terraform stores its state in a Google Cloud Storage bucket. The backend is
defined in `backend.tf` and expects a bucket named `terraform-state-irien-465710` with a
`terraform/state` prefix. Ensure this bucket exists before running
`terraform init` so that the remote state can be initialized.

## Playwright managed proxy subnet

Ephemeral `t-` environments reuse a shared regional managed proxy subnet that
backs the Cloud Run GCS proxy used during Playwright runs. The workflow discovers
an existing proxy subnet in the default network and exposes its name to
Terraform through `playwright_proxy_subnetwork_name`; if no proxy subnet exists
yet, the workflow creates one once and reuses it on future runs. The Cloud Run
job uses a direct VPC network interface on that subnet, avoiding a separate
Serverless VPC Access connector and its dedicated `/28` block.

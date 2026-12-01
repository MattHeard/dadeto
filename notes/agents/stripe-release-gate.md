# Stripe release evidence

Run `node scripts/stripe-payment-fingerprint.js <commit>` for a candidate. The
fingerprint follows imports from payment entry points and includes dependency,
build, workflow, and infrastructure configuration. A payment change can
invalidate previous evidence even when a release leaves the Stripe SDK alone.

The scheduled GCP test always runs its fixture suite. When no successful
default-branch run has published evidence for the candidate's
payment fingerprint, the same ephemeral stack also runs a test-mode Stripe
Checkout, verifies that the signed webhook credits the ledger, and checks that
the Dadeto refund reverses the credit. Production promotion requires release
evidence and an executed Playwright job for the exact release candidate.
A failed or quota-limited test leaves the candidate ineligible and the next
scheduled run retries automatically.

The probe and the real payment test reserve a slot before requesting a sandbox.
The gate budgets 60 reservations over a rolling 30-day window. The repository
owner can manually dispatch a real Stripe test with a one-line override reason
for a critical change. Its annotated reservation records the actor, reason,
commit and run ID, and counts against the same ledger. Even overrides stop at
120 reservations per rolling 30 days. A successful override on the default
branch can supply evidence for the matching fingerprint. Production promotion
still requires a successful release test. Reservations are
remote Git tags under `stripe-sandbox-quota/`, and the provisioning job uses
the repository-wide Actions concurrency group of the same name. Both workflows use the same reservation code. Failed or
interrupted attempts count, since Stripe may have created a sandbox before
the runner received the response. Reruns with a recorded reservation cannot
create another sandbox. The ledger does not include pre-existing sandboxes.


For an urgent release, dispatch `gcp-test` on `main`. Scheduled and manual
full runs qualify by default. Select `test_only` to run a diagnostic without
producing release evidence. Branch runs and provisioning probes never qualify.
Production waits for both the GCP evidence and Full Check on the same trunk
commit. Either workflow finishing can trigger the decision.

Production applies are serialized. While holding the queue slot, the deploy
job compares the tested commit against the SHA stored in Terraform state and
requires it to advance production along trunk. Until the first apply records
a SHA, the workflow uses the commit verified in production evidence run
46377086776 as its baseline. Terraform can write an attempted SHA during a
partial apply, so the exact SHA is eligible to retry until GitHub has a
`dadeto/gcp-prod-apply` success status. The workflow publishes that status
after Terraform succeeds and before running live readiness checks.

For canceled runs, check the independent cleanup job before treating the test
stack as removed. Run 46596490489 lost its Terraform job outputs on
cancellation. The planning job now publishes the environment ID before
Terraform begins so the cleanup job can still locate the run-scoped state.

Live readiness reports an outcome and HTTP status from the production Cloud
Run job. Two false booleans alone did not identify why execution
prod-stripe-live-readiness-fwkfh failed, and live Workbench showed no requests
on December 1. The outcome distinguishes a skipped key format, request
failure, HTTP rejection, or account response without logging credentials or
Stripe response bodies.

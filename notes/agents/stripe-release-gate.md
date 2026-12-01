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


For an urgent release, dispatch `gcp-test` on `main` with
`promote_to_production` enabled. The successful run supplies the exact commit
to production after the same Stripe, Playwright, and cleanup checks as the
schedule. The checkbox defaults to off, so routine manual dispatches and
Stripe provisioning probes provide test results only.

# Beta reconciliation continuity

The original whole-report hash reset the grace period when an unrelated
discrepancy appeared. Track first-seen Firestore timestamps by SHA-256
fingerprint of each issue. Drop resolved entries on every complete scan.
Only counts and incident status leave the audit document. Existing reports
without firstSeen start one fresh observation period on upgrade. Existing
suspensions remain latched. Exercise overlap and recurrence with
test/core/cloud/billing/beta-audit.test.js and the sandbox clock adjustment
in scripts/check-beta-audit.js.

The production runtime uses a shared service identity with datastore.user.
Client rules alone cannot isolate the operator switch from privileged backend
writers. Review those identities and access before launch. Lorandil could
read the control documents but could not create the disabled catalog or
inspect scheduler configuration. Verify the resulting report timestamp
independently of the deployment result.

The 2026-12-11 scheduled pricing logs showed ten HTTP 500 responses with
RangeError and no meter name. A synthetic over-allocation reproduced one
possible source. For that specific CDN quantity failure retain the evidence
digest, omit measured rows and publish only independent handler models.
Look for reconciliation.status equal to cdn-unreconciled. Other errors
remain fatal. Never backfill by changing already published prices.

A skipped scheduler run emits no function error. Monitor the absence of
successful requests across all prod-billing-audit revisions as a second
signal. The Firestore timestamp remains authoritative for admission. Local
Terraform is format-only and Lorandil received HTTP 403 for timeSeries.list.
Use Terraform Validate in Actions and verify the policy and delivery channel
in Cloud Monitoring before activation.

The infrastructure defines a Firebase ruleset. A ruleset alone does not
prove the named database uses it. Lorandil received HTTP 403 reading the
production release metadata. The tests in test/infra/billingFeatureFlag.test.js
guard the source paths, audit invoker and charging defaults only. Check
the deployed release separately. The public billing function also handles
refunds, so shutting off offers must leave that function available.

The production workflow skips a previously successful revision even when
a GitHub variable changes. Use Firestore approval for immediate shutdown.
Verify actual Terraform Apply and deployed flags for configuration changes.

Production price objects are private. Instead of expanding reader IAM,
the scheduled publisher now checks every handler through quoteDendriteUsage
before the create-only write and compares the stored bytes afterward.
A successful publication log carries the UTC valuation date and
verifiedHandlers count. Confirm it matches the catalog handler count.
A different stored object fails the invocation without overwriting history.

Separate tests for disabled admission and normal settlement did not prove
that a pre-shutdown session could finish. The billing-runtime-core test
now persists an outstanding USD 10 checkout at 23:59 UTC, reopens the same
fake database with billing disabled after midnight, and replays payment
and refund events. The balance must reach 10 million once and return to
zero. This test begins with verified event receipts and does not prove
production signature verification.

Separate the reusable prelaunch access checklist from environment-specific
review findings. Keep operational evidence private and report the scope of
each check. A source-level assertion cannot establish deployed permissions.

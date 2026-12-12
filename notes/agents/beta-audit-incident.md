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

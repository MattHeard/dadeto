# Moderation review funding

A moderator first loads the seeded assignment, rates it, and loads the
replacement after selection. The two successful reads have different keys.
An initial 404 releases its reservation. The assignment has a separate
price, so exclude selection from future review-only cost estimates.

The authenticated handler checks the response digest at replay to prevent
an old key from opening new content. Only a digest is retained in the
receipt. The fake Firestore transaction needs an explicit create adapter.
The isolated cloud probe checks both reads and both writes against the
page snapshot. Production charging stays off.

The same funded read helper protects package listing and purchase status.
The isolated checkout fixture deliberately prices automatic status polls at
two credits so they cannot affect purchase and refund assertions. A package
request without authentication uses the public pool. Refund POST handling
stays separate. Never infer live prices from these fixtures.

Run 48869970854 exposed a Stripe Checkout layout with the Card button
inside an iframe. Search frames for the selector as well as the card field.
The test still requires a real sandbox payment, webhook and refund.

The full suite identified uncovered funding outcomes. Exercise failures
with controlled reservation snapshots, then run the paid-lot simulator and
HTTP handlers. A targeted Jest run cannot establish repository-wide
coverage. Use the Full Check artifact to confirm all thresholds.

The scheduled collector supplied only CDN evidence. Pin the dated scenario
inputs separately when filling handler gaps. Test a mixed snapshot with
the actual quote reader and ensure measured entries win. Keep the Terraform
archive in sync with both JSON imports. The focused pricing suite passed
78 tests including the nine-handler snapshot and public route matching.
The isolated story run 48874426496 exposed the live routing boolean reaching the optional transaction callback. Forward only attempt ID and outcome from the story worker. Exercise the bound handler with a committed funded submission.
Run 48948193493 returned HTTP 400 with no submissionKey. The initial HTML claimed readiness before auth loaded. Enable submit only after wiring the handler and inspect the first POST status and key.
The shadow story probe is a real submission in isolated GCP. Give it a distinct UUID and run before the insufficient-funds test drains the anonymous pool. Run 48950565267 verified the funded ledger before exposing this ordering error.
The transactional writer bypasses the legacy save adapter. Wrap the selected writer at startup so the submission carries shadowIntentId into the processor even when funding is active. Run 48953170881 returned 201 without the enqueue event before this fix.

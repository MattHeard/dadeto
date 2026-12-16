# Billing hardening runbook

This runbook applies to the Firestore billing runtime and its Stripe webhook boundary.

## Emergency controls

1. For immediate beta shutdown, set the boolean `billing-controls/purchases.enabled` to false in the production Firestore database. Confirm package offers disappear and a fresh checkout is rejected. Already issued sessions can still settle. Keep webhooks, refunds, balance reads, reservation resolution and reconciliation online.
2. Disable spending for one billing identity by marking its API key suspended. The operation boundary must fail closed before reservation.
3. Disable a package by setting its catalog `active` field to false. Existing purchases retain their immutable pricing snapshot.
4. During provider or ledger uncertainty, use read-only mode: reject checkout and new reservations while allowing status reads and reconciliation.

For a second stop, remove the GitHub variable `PROD_BILLING_ENABLED` or
set it to `false` before the next release. Verify Terraform Apply ran and
both purchase functions report `BILLING_ENABLED=false`. A successful
deployment of the same commit with a recorded apply receipt skips Terraform.
Rerunning that commit cannot be relied on to change runtime settings.
Per-use charging has separate flags and must stay off during this beta.

## Webhook incident response

- Preserve the Stripe event ID, purchase ID, payment/refund identifier, and deployment revision.
- Do not manually add credits. Re-run the verified event through the webhook recovery path.
- Duplicate delivery is safe: the event receipt and ledger source event ID are idempotency keys.
- If a webhook is verified but processing fails, retry after the dependency outage is resolved.
- If a purchase is paid, never apply a later expiry event.

## Ambiguous operations

- `reserved` means credits are held and unavailable to other operations.
- `settled` means the downstream operation completed and the reservation is final.
- `released` means confirmed failure restored the reservation allocations.
- `needs_recovery` means the downstream result is unknown. Do not release until the operation outcome is established.
- Resolve through `billing.resolveOperation`; repeated resolution of a terminal state is harmless.

## Reconciliation

Run `billing.reconcileIdentity(uuid)` in read-only mode and retain the report. Investigate:

- `ledger_balance_mismatch`: ledger event sum differs from aggregate balance;
- `lot_balance_mismatch`: credit lots differ from aggregate balance;
- `provider_payment_without_purchase`: provider payment has no matching purchase.

Detection comes before repair. Any corrective action must reference the original provider event or an approved manual adjustment record.

## Secret rotation

Deploy the replacement Stripe webhook secret, verify test-mode delivery, then remove the old version after the provider rotation window. Never log or paste secret values. A signature failure is an availability/security event, not a reason to bypass verification.

## Production gate

For the limited purchases-only beta, retain evidence of focused tests,
cloud packaging, sandbox checkout and refunds, reconciliation, IAM and secret
review, alerts and shutdown recovery. Defer the independent professional
review until the first of USD 1,000 cumulative gross revenue, a proposed
increase in limits or unrestricted launch. Keep purchases suspended at
that milestone until the review is complete. Refunds do not reduce gross
revenue. The beta query parameter controls discovery only. Anyone can
supply it. It is not an access control.

After explicit authorization, confirm the operator approval is false.
Set the GitHub Actions repository variable `PROD_BILLING_ENABLED` to the
string `true` before a new main commit passes the release gate. Verify
the resulting production apply and both purchase functions' deployed
flags. Keep approval false until ready for the controlled purchase. Enabling this flag
does not seed catalog data or configure prices; those remain separate, reviewed
steps.

## Operator approval for beta purchases

Use the authenticated [Firestore console](https://console.cloud.google.com/firestore/databases/production-restore-2026-07-01-08-59/data/panel?project=irien-465710)
in project `irien-465710`. Confirm the database matches the production workflow,
especially after a restore. In collection `billing-controls`, document
`purchases`, use a **boolean** field named `enabled`. Leave it false during
setup. Only the operator should change it to true after launch approval.
Set it to false to stop new offers and checkout requests. No redeployment
is needed for this field once the deployment is armed.

The deployment flag PROD_BILLING_ENABLED must also be armed. A missing
approval, read error or existing `billing-controls/suspension` document
blocks new purchases even with that flag enabled. Investigate discrepancies
before clearing a suspension. This control does not cancel sessions already
issued or stop refunds and payment webhooks. Per-use charging stays separate.
Never expose a client-side write path to the control documents.

## Limited beta purchase capacity

Each USD 10 checkout reserves one of five slots in `billing-budgets/checkout`
in the transaction creating its pending purchase. The limit covers all customers.
A confirmed expiry releases capacity on the next admission. Pending and
ambiguous sessions carry over across UTC days. Paid purchases, even refunded
ones, count through the UTC day of settlement. Returning via Cancel does not
prove expiry. A checkout interrupted before its session ID was saved may
hold capacity indefinitely. Reconcile with Stripe before any manual repair.
Never clear the budget to unblock a customer. This cap limits checkout volume,
not Google Cloud spending or the number of failed requests.

## Reconciliation and incident response

Cloud Scheduler invokes the private prod-billing-audit function every 15
minutes. It compares successful Stripe charges carrying Dadeto purchase
metadata with purchases, refunds, issuance events, signed ledger totals and
remaining lots. A missing or older-than-45-minute report prevents new
production checkout. Inspect billing-controls/audit for checkedAt (UTC
milliseconds), discrepancies and grossCents. Any discrepancy present on every scan for at least
15 minutes, even as other discrepancies change, creates a persistent
billing-controls/suspension document. The USD 1,000 milestone stops new
purchases at the next scan. An incomplete scan emits billing_audit_failed
and leaves the last successful timestamp unchanged.

Before enabling purchases, confirm production error notifications reach
the operator. On billing_review_required or a stale scan, disable approval,
compare provider events with the matching Firestore records, and retain
evidence of any correction. Allow pending webhooks and refunds to finish.
Confirm a fresh clean audit and the review milestone status before clearing
the suspension. Clearing a suspension does not change operator approval.
Never delete the purchase budget or manually edit balances to clear alerts.

## Launch and rollback

Before arming, run `node scripts/check-beta-preflight.js` with an authenticated
gcloud session. This read-only check expects both purchase flags and operator
approval off, nine active usage handlers with charging off, the expected catalog, a fresh clean audit below the review
threshold and no suspension. If it fails, leave approval off and investigate.
A pass does not verify IAM, alert delivery or live webhooks. Update the handler
inventory and flag projection in scripts/beta-usage-check.js when adding chargeable paths.
Repeat immediately before arming since these reads are separate.

For the limited beta, retain one Firestore database to preserve atomic writes.
Database writers can affect financial records and approval controls. Revisit
this accepted risk at professional review or before expanding access or limits.
Verify Stripe credential isolation before arming.

1. Keep all charging off. Verify the deployed revision, live Stripe account,
   webhook destination and events, active USD 10 package, quote and audit.
2. After explicit launch authorization, arm purchases only with approval
   false. Check that direct checkout fails. Keep usage charging off.
3. The operator sets approval true and signs in through each site's beta
   page. Cancel one checkout and verify no credits. Complete one USD 10 live
   purchase personally. Confirm one payment, one matching credit entry,
   return navigation, a clean reconciliation and no duplicate on refresh.
4. Request the unused balance refund. Verify the Stripe refund, reversal
   ledger entry and original balance. Retain redacted IDs and timestamps.
5. For rollback, set approval false, verify offers disappear and a fresh
   checkout fails, and review outstanding Stripe sessions for expiry.
   Use the deployment stop for defense in depth. Keep settlement online.

Residual exposure includes provider fees, disputes, unauthorized access,
abuse of public endpoints, and cloud compute, storage and CDN spend outside
the subsidy budget. Reconciliation scans provider history and stored
purchases, so reassess scan duration and costs before scaling.

## Create-only catalog preparation

Use the approved deployment identity or an authorized operator with an
authenticated gcloud session. Review `docs/beta-purchase-catalog.json`
and verify the target database after any restore. Run
`node scripts/prepare-beta-catalog.js --create-disabled` once. The script
checks both deployed purchase flags, requires empty package and price
collections, then atomically creates the USD 10 offer, the fixed USD
package snapshot and a false operator approval. Existing documents are
never overwritten. Run `node scripts/prepare-beta-catalog.js` for a read-only
check while disarmed. Do not use the historical test seed in production.
The USD package snapshot is separate from the daily usage price registry.

The live readiness job reports webhookStatus separately from Stripe
account readiness. Require configured before launch. A 403 requires the
operator to inspect the live destination or authorize webhook metadata
reads. No signing secret or API key should be copied into a report.

## Monitoring verification before approval

Confirm PRODUCTION_ALERT_EMAIL is configured in the production workflow.
In Cloud Monitoring verify both Production Cloud Function errors and
Production billing audit missing for 45 minutes are enabled and routed to
the operator. Confirm two successive scheduled writes advance the audit
timestamp and check successful request counts for prod-billing-audit across
all revisions. Verify delivery through the notification channel before
arming. A missing metric alert cannot establish the first run succeeded.
If reports stop, leave approval off until the next complete clean scan and
investigate Scheduler, invoker permissions and Stripe connectivity.

## Access review before launch

Repeat this review after deployment, identity changes and credential rotation.

1. Compare deployed credential references and version numbers with the
   approved configuration. Keep all values hidden.
2. Check the audit service invocation policy and inherited grants. Verify
   the scheduled job can invoke it and public callers cannot.
3. Review the identities used by each service and whether every permission
   is needed. Verify the deployed database rules for the active database.
4. Record exceptions and operational evidence in a private location. Resolve
   unexpected access before proceeding. A passing configuration test covers
   only the settings it inspects.

### Staged billing identity migration

The production Terraform input `billing_runtime_versions` defaults to an empty map.
For each approved migration, edit the cumulative map in
`infra/billing.auto.tfvars.json` in the release commit. Terraform loads this
file ahead of the frozen workflow environment fallback in precedence. The
nonproduction routing guard ignores production pins. Each entry selects both the dedicated identity and an explicit
Secret Manager version. Omitting an entry restores the shared route and removes
the dedicated Terraform deployment and database grants. Keep the shared grants
and versions available through rollback verification.

| Entry | Secret | Verification before proceeding |
| --- | --- | --- |
| webhook | dadeto-stripe-webhook-secret-prod | Preserve the current signing version. Verify signed delivery and duplicate handling. |
| audit | dadeto-stripe-audit-key-prod | Verify the next scheduled reconciliation completes cleanly. |
| checkout | dadeto-stripe-checkout-key-prod | Verify sandbox purchase and settlement. Keep production purchases disabled. |
| refunds | dadeto-stripe-refunds-key-prod | Verify sandbox refund and reversal, and a 405 for POST on the offers URL. |
| readiness | dadeto-stripe-readiness-key-prod | Verify account and webhook endpoint reads without database access. |

Before each switch verify the secret-level accessor, enabled version, deployer
permissions and Terraform plan. Confirm the deployed revision uses the expected
identity and version. Check for access failures before advancing. Revert the
entry on failure while the old grants remain available. Never put key values
in Terraform. The refunds version also moves package and purchase-status reads to the reads
identity. In ephemeral test environments and after production opts in, send
authenticated refund POST requests to the billing-refunds function with the
existing authorization and idempotency headers. The billing-packages endpoint
then accepts only reads. Roll back clients to the combined endpoint if the
refund entry is removed. Verify no other callers depend on the old POST route
before switching production.

### Retiring shared Stripe grants and rolling back

After verifying all five dedicated routes, both credential-free reads and
active traffic, set `retire_shared_stripe_access` to true in the release
tfvars. This removes the shared runtime's two Stripe accessor bindings.
Keep both secret resources and pinned versions available. Run Verify billing
secret metadata and confirm shared is false on every row. Check inherited
access separately. Keep purchases and usage charging disabled.

To roll back, first deploy with the retirement flag false and all pins intact.
Verify shared access on the legacy key and webhook signing secret and check
the enabled versions. Only then remove the affected route pin in a second
release. Coordinate refund client routing with that release. Repeat live
readiness and beta preflight before considering any billing change.

Run Verify beta launch metadata on main before arming. It compares the
named production Firestore release with the reviewed rules file and checks
the two enabled alert policies against the configured operator channel.
A release mismatch requires review of the deployed rules. Never publish a
replacement automatically. Check actual email delivery separately.

### Controlled refund drill

Only after explicit approval and the operator's own verified purchase,
use the purchaser's authenticated session to POST to the deployed
`prod-billing-refunds` endpoint. Use a fresh UUID as the Idempotency-Key
and JSON body `{"purchaseId":"<Dadeto purchase ID>"}`. Keep the Firebase
bearer token inside the authenticated client. The offers endpoint rejects
POST. See `test/e2e/stripe-real-payment.spec.ts` for the sandbox request.

A 200, 201 or 202 response alone does not prove settlement. Confirm the
provider refund, a single matching ledger reversal, the original balance
and a clean audit. On timeout or ambiguity stop and reconcile before
retrying. Retain the same idempotency key for the same operation. Keep
purchase approval off during investigation and leave settlement running.

### Production client access

Only `infra/rules/production.rules` is approved for the backend-only
production database. Run Test and install production Firestore rules
on main without install to test in isolation. After CI and sandbox success,
select install to create the release for production-restore-2026-07-01-08-59.
This workflow refuses to replace a different release. Verify the beta
metadata workflow, scheduled audit and HTTP endpoints after deployment.

The initial state had no named release. Keep billing disarmed if a client
breaks. Restore service through the authenticated backend or a reviewed,
narrow replacement policy. Do not publish the permissive story rules or
delete the production release as a shortcut. Server IAM remains separate.

## Preparing the usage rollout

The purchase beta keeps PROD_DENDRITE_USAGE_ENABLED false. Terraform
grants access to daily prices. The unused marketing secret container
remains empty and requires no key or runtime access.

For each new reservation the transaction checks available paid credits
before debiting them. A positive balance unlocks the third pool for that
action, including any shortfall after the last paid credit. At zero only
registered and guest pools remain for signed-in accounts. The stored
paymentMethod field retains its original name for ledger compatibility.
No Stripe lookup is required.

Run gcp-test on main with test_only and stripe_real_e2e true. Verify
the funded usage step and cleanup. Exercise exhausted budgets for both
offer reads and purchase status. These calls use the same cutoff as other
intents. A 402 blocks the read, while Stripe settlement continues.
Keep refunds and webhooks running. Check the latest main release receipt
before changing settings. Use a fresh release for flag changes and verify
all nine handlers. To roll back charging set PROD_DENDRITE_USAGE_ENABLED
false, apply a fresh release, and run verifyUsageOff from
scripts/beta-usage-check.js on the production inventory. Changing the
purchase switch does not disable usage charging.

### Usage activation and rollback

On a fresh main release verify all eight paid intents in the real Stripe
sandbox, including retry and failure receipts. The sandbox advances the
ledger date for the reset test. The projection apply switches off both
usage and legacy author charging. The rollback step requires nine active
handlers with usage off and an available package without a metering key.

For approved activation set PROD_DENDRITE_USAGE_ENABLED to true, leaving
PROD_BILLING_ENABLED unchanged. Release a new main revision through gcp-test and Full Check.
A revision with a successful apply receipt skips repeat applies.
Use verifyUsageOn from scripts/beta-usage-check.js on the production
function inventory. Inspect the Terraform Apply step, the current
dated price registry and the billing audit. If any check fails, set
PROD_DENDRITE_USAGE_ENABLED to false and release another new main revision.
Confirm verifyUsageOff passes and packages are still available.

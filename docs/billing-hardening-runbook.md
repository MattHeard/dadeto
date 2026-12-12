# Billing hardening runbook

This runbook applies to the Firestore billing runtime and its Stripe webhook boundary.

## Emergency controls

1. Disable new billing activity by setting the GitHub Actions repository variable `PROD_BILLING_ENABLED` to `false` (or removing it) and running the `gcp-prod` workflow. Terraform defaults `billing_enabled` to false and injects `BILLING_ENABLED=false` into cloud functions. The flag hides package offers, rejects checkout before side effects, and rejects new operation charges/reservations. Keep balance reads, purchase webhooks, refunds, existing reservation resolution, and reconciliation enabled so in-flight activity can complete.
2. Disable spending for one billing identity by marking its API key suspended. The operation boundary must fail closed before reservation.
3. Disable a package by setting its catalog `active` field to false. Existing purchases retain their immutable pricing snapshot.
4. During provider or ledger uncertainty, use read-only mode: reject checkout and new reservations while allowing status reads and reconciliation.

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

Enable passive billing only after focused tests, cloud packaging, webhook test-mode verification, reconciliation review, IAM/secret review, and an independent adversarial review have all produced retained evidence.

To enable new billing activity, set the GitHub Actions repository variable
`PROD_BILLING_ENABLED` to the string `true` and run `gcp-prod`. If the variable is
unset or has any other value, production remains disabled. Enabling this flag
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

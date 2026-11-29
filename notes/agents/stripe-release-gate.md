# Stripe release evidence

Run `node scripts/stripe-payment-fingerprint.js <commit>` for a candidate. The
initial input set is intentionally conservative until payment's shared code
dependencies can be enumerated. Do not enable sandbox creation based on this
initial set without measuring churn against the creation budget.

Before enforcing promotion, require a full Dadeto Checkout run, signed Stripe
webhook credit, and a refund verified against the Dadeto ledger. A successful
sandbox provisioning probe alone is insufficient. Keep payment fixture tests
on every release candidate. Persist successful evidence by fingerprint and
reserve quota atomically across probe and end-to-end workflows before creating
a real sandbox. Missing evidence must hold promotion and remain retryable.

The probe now reserves a slot before requesting a sandbox. Reservations are
remote Git tags under `stripe-sandbox-quota/`, and the provisioning job uses
the repository-wide Actions concurrency group of the same name. Any later
real-Stripe job must use the same group and reservation code. Failed or
interrupted attempts count, since Stripe may have created a sandbox before
the runner received the response. Reruns with a recorded reservation cannot
create another sandbox. The ledger does not include pre-existing sandboxes.

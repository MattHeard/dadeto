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

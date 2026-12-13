# Staged billing identities

Tracing the handlers in src/cloud/billing/index.js showed that package reads
and refund submission share an entry point. Separate those paths before
moving reads to an identity without Stripe access. Keep the readiness job
separate from reconciliation.

The first Terraform stage creates production accounts only. Verify the plan
contains no runtime or grant changes. After operator grants, check effective
access before switching callers and retiring shared secret access. Test with
sandbox checkout, settlement and refund before any live activation.

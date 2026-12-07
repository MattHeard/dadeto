# Beta purchase switch

The production billing switch previously enabled charging for Author UUID
lookups as well as enabling checkout. The function now uses its dedicated
Terraform switch, which defaults to false. The GCP test workflow explicitly
enables that dedicated switch to keep exercising the usage charging path.

The Author UUID and production workflow Jest suites passed 12 tests.
Terraform formatting passed for infra/functions-v2.tf.

Both sites now render Buy credits through the existing beta reveal path.
Dendrite's menu script is generated from src/browser/contentsMenuToggle.js.
Stripe returns to beta billing routes. The originating site is stored in
the checkout tab and resolves to one of two fixed home links.

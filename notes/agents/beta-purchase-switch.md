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

The production billing entry scripts are served at the site root and load
shared modules from /core. The old /src/core imports returned 404 before
the screen could initialize. The cloud browser check now waits for the
actual sandbox offer and checks both beta return links.

An explicit test-only Stripe dispatch cancelled a previous run after sandbox
provisioning. Explicit real Stripe tests now queue in their own workflow
concurrency group with cancellation disabled. The Terraform job still uses
the shared sandbox quota group across workflows.

Disabling purchases hides offers and blocks new Checkout sessions. Refund
requests for existing purchases remain available through the authenticated
refund handler and retain its ownership and provider checks. The matching
webhook can still settle payments and apply confirmed refunds.

Production Checkout originally returned 503 without CORS headers on OPTIONS.
Billing browser endpoints now apply the environment origin allowlist before
their application handlers. The Playwright HTTP origin is supplied through
the same configuration used by other Cloud Functions.

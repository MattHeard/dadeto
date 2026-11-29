# Stripe test secret ownership

The temporary gcp-test stack used to import manually created shared Stripe test secrets and then destroy the stack. That gave the cleanup job ownership of user-entered credentials.

The workflow now creates fixture secrets named with the temporary environment suffix and never imports sandbox credentials. The checkout function, webhook function and Playwright job resolve those fixtures through the same Terraform names. Production names are unaffected.

The fixtures support automated tests. A test against Stripe itself needs a sandbox webhook endpoint and a matching signing secret. Keep real sandbox credentials in separately managed Secret Manager resources and keep them outside the CI stack's state.

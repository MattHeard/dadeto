# Stripe test secret ownership

The temporary gcp-test stack used to import manually created shared Stripe test secrets and then destroy the stack. That gave the cleanup job ownership of user-entered credentials.

The workflow now creates fixture secrets named with the temporary environment suffix and never imports sandbox credentials. The checkout function, webhook function and Playwright job resolve those fixtures through the same Terraform names. Production names are unaffected.

The fixtures support automated tests. A test against Stripe itself needs a sandbox webhook endpoint and a matching signing secret. Keep real sandbox credentials in separately managed Secret Manager resources and keep them outside the CI stack's state.

## Fresh Stripe sandbox smoke test

Dispatch gcp-test with `stripe_sandbox=true` to provision an unclaimed Stripe sandbox in an isolated CLI profile. This run registers the temporary GCP webhook, writes the returned test credentials to versions of the run-specific Secret Manager secrets, and updates the temporary deployment. Stripe issues a test payment, the GCP webhook applies a credit to the ephemeral database, and the smoke test refunds the payment in Stripe. Checkout Session creation is verified separately and the unpaid session is expired. The test does not exercise the hosted Checkout page or apply the refund to the Dadeto ledger.

The script deletes the webhook registration and lets Stripe expire the unclaimed sandbox. Terraform cleanup removes the run-specific secrets. The CLI writes credentials and a claim link to stdout, so the script captures its output and reports only sanitized errors. The user-entered shared sandbox key is not used.

In the first opt-in run, Stripe CLI returned without issuing a sandbox key. A local repeat showed the CLI can return a browser authorization flow even in non-interactive mode. Provision before Terraform so that a runner without a sandbox key can stop before allocating cloud resources. A browser authorization response is a failure for an unattended run.

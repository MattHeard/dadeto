# Stripe App provisioning probe

Anonymous Stripe CLI creation succeeded locally once and required browser authorization on GitHub Actions. Test authenticated provisioning before coupling it to infrastructure deployment.

Dispatch gcp-test with `stripe_app_probe=true` to request one unclaimed sandbox through the Stripe App testing channel. This mode skips GCP and verifies the returned key against the Checkout Sessions API. Configure the `stripe-sandbox-provisioning` GitHub environment with its secret `STRIPE_APP_SANDBOX_KEY` and variable `STRIPE_SANDBOX_TEST_EMAIL`. Use the managed app sandbox key generated after Stripe App setup. Stripe sends a claim email to the configured address, and the probe keeps the sandbox unclaimed until Stripe expires it.

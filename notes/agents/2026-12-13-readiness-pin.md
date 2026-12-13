# Readiness cutover

The shared API key uses version 2. The operator confirmed enabled version 1 for
the dedicated readiness secret, so pin only readiness in gcp-prod. Verify the
deployed Cloud Run job identity, secret reference and execution after promotion.
An account permission failure skips webhook discovery. Check webhookStatus
separately even after a successful exit. Revert the map entry if the new
identity cannot run the check. Preserve all other credentials during rollout.

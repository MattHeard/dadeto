# Pin checkout to the tested release

Production run 49240929745 checked out f1da601bd9 while inheriting a newer
workflow environment with the audit pin. The dedicated audit passed at 08:15
UTC. Put subsequent pins in the release checkout and fingerprint tfvars changes.
Keep the workflow fallback stable until older release candidates have cleared.
Verify the checkout identity and version with billing disabled after promotion.

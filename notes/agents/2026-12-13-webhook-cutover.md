# Webhook identity cutover

The signing key and API key have independent version histories. The deployed
payment webhook used signing version 2 before migration. Keep that pin while
switching its identity. Preserve readiness version 1 in the cumulative map.
Check the deployed service account, signing reference and active revision
after promotion. Verify sandbox settlement before removing shared access.

# Deployed shadow telemetry probe

A production request returned the expected 405 but its execution logs
had no matching observation at lookup. The ephemeral release test can
check structured delivery against the exact deployed revision using a
GET that causes no Firestore writes. Scope the lookup to the response's
execution ID so earlier logs cannot satisfy the probe.

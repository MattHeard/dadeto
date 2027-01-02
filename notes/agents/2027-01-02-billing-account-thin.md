# Billing account page size gate

`npm run non-core-thin` reported 53 lines against a limit of 50 for the billing account entry point. The sole violation was in the entry point, so the repair names the response body and overview element locally to avoid wrapped calls. The error fallback, rendering order, and checkout call stay the same.

Run the thin-file gate before broader checks when an entry point grows. This failure also appeared in the Full Check for the unrelated report change in PR #2998.

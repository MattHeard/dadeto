# Billing authentication after a long pause

Two production checkout POSTs returned 401 before ownership resolution.
The old fresh-token callback only read session storage. Expiration was
plausible but the logs did not establish the precise verification failure.

Wait for Firebase restoration and request a forced refresh at purchase time.
Compare the tab identity with the active Firebase user and discard results
that race a session change. The backend still verifies every token. Only
the existing internal Playwright proxy uses its injected tenant token.
A missing credential or 401 asks for a new sign-in without replaying checkout.
Check the deployed Google auth, checkout and payment return scripts together.
Keep purchases off until the operator resumes the cancellation drill.

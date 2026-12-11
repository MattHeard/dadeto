# Moderation review funding

A moderator first loads the seeded assignment, rates it, and loads the
replacement after selection. The two successful reads have different keys.
An initial 404 releases its reservation. The assignment has a separate
price, so exclude selection from future review-only cost estimates.

The authenticated handler checks the response digest at replay to prevent
an old key from opening new content. Only a digest is retained in the
receipt. The fake Firestore transaction needs an explicit create adapter.
The isolated cloud probe checks both reads and both writes against the
page snapshot. Production charging stays off.

The same funded read helper protects package listing and purchase status.
The isolated checkout fixture deliberately prices automatic status polls at
two credits so they cannot affect purchase and refund assertions. A package
request without authentication uses the public pool. Refund POST handling
stays separate. Never infer live prices from these fixtures.

The deployment flag is read at startup. Bind a callback instead of caching
Firestore approval so warm instances see changes. Exercise both endpoints
against a changing control document in purchase-control.test.js. Keep
refunds and webhook handling independent of the purchase decision.
The deployed writer now reserves capacity before creating a Stripe session. The Jest queue models serialized transactions. The isolated GCP probe races five actual Firestore transactions after canceled and refunded checkouts to test contention.
The three daily marketing pools are 3M, 4M and 3M credits. Reject malformed or inflated balances before allocation and before releasing a reservation. The simulator tests cover full exhaustion and a new UTC day.
The existing reconciliation helper received no provider payments. The private audit now compares provider metadata and issuance separately, preserves a suspension through clean scans and requires a fresh audit at transaction admission. Verify the private scheduler identity and notification delivery in GCP.

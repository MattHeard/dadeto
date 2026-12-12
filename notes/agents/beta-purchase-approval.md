The deployment flag is read at startup. Bind a callback instead of caching
Firestore approval so warm instances see changes. Exercise both endpoints
against a changing control document in purchase-control.test.js. Keep
refunds and webhook handling independent of the purchase decision.
The deployed writer now reserves capacity before creating a Stripe session. The Jest queue models serialized transactions. The isolated GCP probe races five actual Firestore transactions after canceled and refunded checkouts to test contention.

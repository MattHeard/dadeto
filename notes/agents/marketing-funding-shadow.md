# Marketing funding shadow rollout

The funding planner takes a trusted eligibility tier, available integer
balances, and a pinned quote with both retail and direct-cost credits.
Signed-in users spend paid credits first, even without a saved method.
The pools cover the unpaid sticker price, including the markup for fixed
costs. A shortfall produces no allocation. Direct-cost proration previously
understated budget use. Keep the cloud check's 400-credit sticker price and
100-credit direct cost distinct so it catches regressions. With 200 paid
credits the subsidy is 200 credits.

The proposed daily budget is USD 10 in retail value, split
USD 3 for anonymous, USD 4 for registered, and USD 3 for accounts with a
billing method. Each tier can spend from its own pool and the pools below it.
The next slice must create UTC-day shadow balances, persist attempt IDs and
the quote used for reservations, and run the decision against one server-side
intent without changing access or charging users. An expired reservation must
return funds to its original day. Payment method eligibility must come from
verified server-side data. An authenticated-only intent can provide evidence
for signed-in requests but cannot exercise anonymous traffic.

Targeted check:
`node_modules/.bin/jest --runInBand test/core/cloud/billing/marketing-funding-core.test.js`.

The ledger uses a Firestore transaction to update the daily balances and the
attempt together. It records insufficient decisions without debiting a pool.
It tracks simulated paid consumption separately from the real account balance.
Replay reads the stored attempt before deriving a new allocation. A release
credits the day stored on that attempt, including across midnight.

The targeted ledger tests cover partial paid funding, settlement, insufficient
funding, and repeated release across UTC days. Dendrite wiring still needs a
dated USD quote and trusted evidence of an attached payment method. The Stripe
customer mapping alone establishes only that a customer record exists.

The page-writing pilot matches the publisher's `write-story-page` operation.
The quote adapter reads observed direct cost and divides by successful intents
using integer arithmetic. It takes the retail price from the publication and
pins the valuation date plus input hash. A missing or malformed publication
leaves the request without a shadow quote. The page submission HTTP handler
queues work, so a recorded enqueue alone cannot prove the asynchronous write
completed or justify counting it as a settled page write.

The pilot stages the enqueue and reservation in one Firestore transaction.
If the client loses the commit response, the fallback uses a create-only
write, preserving the original submission and its attempt ID. The processor
records settled or released with its completion write and can recover that
outcome on a replay. Set the pricing bucket and Stripe read-secret ID through
Terraform for the target environment. The function identity, rather than the
operator, receives access to published quotes and to the restricted key.

For deployed verification, run the GCP workflow with `test_only=true` and
`stripe_real_e2e=true`. Terraform creates a dated synthetic quote under the
test run's bucket prefix and selects that run's Stripe sandbox key version.
The workflow submits real pages after Playwright and checks that all three
tiers settle, the correct pool is debited, and simulated paid funding leaves
the source credit balance intact. The pilot variables default to off for
production.

The first isolated run (48111579807) wrote the page completion marker, but
the ledger stayed reserved. The processor tried reading through the Gen 1
trigger snapshot reference. Read both the current submission and its final
marker through the explicitly configured Firestore client, which selects the
named test database. Replay tests use an event snapshot without a read method.

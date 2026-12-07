# Marketing funding shadow rollout

The funding planner takes a trusted eligibility tier, available integer
balances, and a pinned quote with both retail and direct-cost credits. It
spends paid credits first for accounts with a billing method. The remaining
share of estimated direct cost is rounded up once and allocated in order from
the eligible pools. A shortfall produces no allocation.

The initial proposed daily budget is USD 10 in estimated direct cost, split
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

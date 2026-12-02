# Daily billing cost calculator

Run `node scripts/calculate-billing-cost-registry.js < pricing-input.json`.
The command reads one JSON object and emits one registry entry to standard
output. It has no clock, network access, or Firestore writes.

Supply `operationId`, `valuationDate` (YYYY-MM-DD), optional `sourceCommit`,
`rates`, `paths`, `markupBps`, and optional `allocatedOverheadUsd`.
Each rate is keyed by meter and contains `unitCostUsd` as a decimal string
with at most 18 fractional digits. Supply existing pricing metadata such as
SKU, region, and effective date alongside the rate. Each path contains
`pathId`, `weightBps`, and `usage`. Usage rows contain `meter` and an integer
`quantity` in the matching rate's unit. Extra usage fields such as measurement
provenance are retained. The weights must sum to 10,000.

The author UUID example in the focused Jest test uses two paths with equal
weights and 100% markup. The result is a direct cost of USD 0.00000844351 and a
candidate price of 17 credits. The source walk showed that sub-microdollar
rates and fractional path weights cannot be represented in the existing
whole EUR-micro pricing calculation. The calculator uses scaled integers
throughout, applies markup to direct cost plus overhead, then rounds up once
at one million credits per USD. Null overhead contributes zero to the
arithmetic while recording that overhead has yet to be estimated.

The generated document is a cost estimate. Publishing customer prices is a
separate integration with the existing billing runtime.

# Blended Dendrite CDN pricing

Use the dated aggregate billing export to avoid assigning a geographic
billing destination from a CDN cache identifier. The input builder divides
each meter's total USD cost before credits by its billed quantity. It
keeps lookup, transfer, and fill rates separate and records the source SKU
IDs and aggregate observed quantity. Unclassified traffic, intents without
successes, and the billed remainder stay unallocated. The builder rejects
overallocations. The snapshot calculator applies markup and rounds once
after dividing by the successful intent count.

Run `node scripts/prepare-dendrite-cdn-price-input.js < evidence.json` on
the scheduled capture, then pass the input to
`node scripts/publish-dendrite-shadow-prices.js`. Retain the original
evidence privately under its SHA-256 digest. The December 4 production
replay yielded four CDN-based shadow candidates for December 7 at
2–3 credits each. These candidates account for CDN meters. The capture
had no correlated writing submissions, and other costs still need evidence.

The scheduled function can derive the same input from a private,
create-only `evidence/YYYY-MM-DD.json` object when the explicit
`inputs/YYYY-MM-DD.json` object is absent. The snapshot uses the
existing create-only price path and retains the evidence digest.
Stage evidence and any explicit input before the schedule. A later
change to the source for an already published day will produce a
conflict, preserving the original snapshot. Automatic collection and
staging of the evidence object still need wiring.

The reader CLI delegates aggregation to the reusable reader observation
module. The December 4 live replay at the same cutoff kept the same
4,789-row aggregate. The capture digest list now includes that module.
This allows the cloud collector to reuse the existing privacy boundary
and origin-fill attribution rules.

The scheduled function collects aggregate CDN evidence itself when the
dated object is missing. It reads the detailed billing table with a query
byte cap and reads bounded load-balancer log pages through Cloud Logging.
The Logging API field mask can select the complete JSON payload only.
The shared reducer discards that payload and all request-level fields
before writing evidence to Storage. An existing dated object wins over a
concurrent or later capture, so the snapshot remains reproducible.

The production REST replay for December 4 returned 693 billing groups and
the same 4,789-row reader aggregate and four candidate prices as the
operator replay. It used the operator identity. Verify deployment and
authorization for the dedicated publisher independently.

Scheduled evidence also retains aggregate writing stages using the same
cutoff and reducer as the operator replay. This records late processor
and renderer returns against their enqueue day while removing correlation
and attempt IDs. The December 4 live replay matched both writing
summaries, with zero submissions. A separate replay of a synthetic enqueue
and next-day processor return matched the prior CLI and retained two
confirmed writes. Writing observations are evidence for future allocation.

Keep Node crypto and SQL file access in the adapters. Core receives the
evidence digest and the configured API client from the entry point.
The dependency and thin-adapter checks catch boundary regressions on
this path. A fixed-cutoff REST replay after the boundary change preserved
both observation summaries.

The billing administrator grants the publisher BigQuery Data Viewer on
the configured detailed export table. The deploy account manages project
job access but lacks permission to administer the table. The Terraform
removed block leaves the externally managed table grant in place.

Use the exact pre-markup total divided by all attempts to decide if an
intent qualifies for aggregate accounting. Five credits or less qualifies.
A reconciled input must explicitly attest `costCoverage:
'all-attempt-direct-costs'` and supply `attemptedIntents`, including
unsuccessful attempts, on the same UTC observation day. The snapshot
retains that day's aggregate direct cost and attempt count. CDN capture
carries the request count but leaves metering unclassified because the
capture only prices CDN meters. The page shadow ledger skips per-attempt
reservations for a priced intent classified for aggregate accounting.

The daily snapshot publishes proposed controls under each fully observed
entry's `metering.controls`. The initial quota thresholds are 10 direct-cost
credits per attempt globally and 20 for a verified user. These thresholds
are provisional proxies for the cost of checking counters and rejecting
requests. The limits are the floor of a daily direct-cost budget divided
by the unrounded expected cost per attempt. Initial budgets are one dollar
per intent globally and one cent per account per intent. A zero limit
means an average attempt exceeds the budget. The intent catalog declares
where a verified account is available for a user quota.

The independent charge starts above five credits in expected direct cost
and uses the candidate price. A day without successes has no charge quote.
The policy directs unauthenticated charges to marketing funds and declines
when funds run out. These are shadow decisions. Serving paths do not apply
new quotas or reject requests based on this publication.

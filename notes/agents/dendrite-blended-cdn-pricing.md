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

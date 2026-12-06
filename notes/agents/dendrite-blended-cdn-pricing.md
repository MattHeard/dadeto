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

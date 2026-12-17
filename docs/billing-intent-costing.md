# User action cost catalog

A **user action** is one outcome a person requests, such as writing a story page.
The catalog and logs retain `intentId` as the identifier for each action.

The [initial catalog](billing-intent-catalog.json) assigns costs to the outcome
a user asked for. A Cloud Function call, document write, trigger, or retry is
a contribution to that outcome. Counts and weights are initial assumptions
until correlated measurements replace them.

## Source traces

### Access my author profile

The [browser sign-in callback](../src/core/browser/google-auth-cache.js#L123)
currently looks up the author UUID as a side effect of signing in. The desired
paid action is an explicit profile lookup. It needs an idempotency
key and a funded identity before we enable billing for it.
The [author resolver](../src/core/cloud/get-author-uuid-v2/get-author-uuid-v2-core.js#L30)
reads the author record and writes a UUID on first access.
[Billing](../src/core/cloud/get-author-uuid-v2/billable-operation.js#L36)
reserves and settles the credits against the same attempt. Both credit-lot and
pricing-snapshot reads depend on the records present.

The earlier 17-credit estimate uses the two synchronous paths and a 50/50
blend. First access also writes to the collection watched by the
[author trigger](../infra/main.tf#L1251). That trigger exits without rendering
when the new record is clean under the normal first-access assumptions.
Include the invocation in the eventual measurement even though it exits early.

### Write a page on an existing story

One submission is the action. The
[submission handler](../src/core/cloud/submit-new-page/submit-new-page-core.js#L549)
resolves the target and stores a submission. A
[Firestore create trigger](../infra/main.tf#L1112) processes it. The processor
[creates a page and links the incoming option](../src/core/cloud/process-new-page/process-new-page-core.js#L592)
if needed. It then writes the variant and one document for each outgoing
option, increments story statistics, and marks the submission processed.
It may also create a missing author record.
[Finalization](../src/core/cloud/process-new-page/process-new-page-core.js#L1448)

The variant write can trigger rendering. A new page can also mark the source
variant dirty and trigger its render. A render persists HTML and alternate
content in Cloud Storage, can write reverse links and clear render flags in
Firestore, and requests cache invalidation. Where visibility changes propagate,
the renderer can walk the incoming-option chain and update ancestors, so depth
and thresholds matter. Marking the author dirty can trigger a read of their
existing variants and the pages for visible variants, followed by a profile
HTML write. These are concrete reasons to expect the cost to vary among
stories and authors. Treat the size of that spread as a measurement question.
[Render persistence](../src/core/cloud/render-variant/render-variant-core.js#L3494)
· [Visibility propagation](../src/core/cloud/render-variant/render-variant-core.js#L185)
· [Author profile rendering](../src/core/cloud/render-author/render-author-core.js#L104)

Each moderation decision counts as one user action. Background sweeps
without a reliable causal link belong in shared overhead. The catalog assumes
roughly equal weights across the three entry paths for now. The modeled
page price uses assumed render and trigger counts.

### Start a story with its opening page

The [submission handler](../src/core/cloud/submit-new-story/submit-new-story-core.js#L326)
saves the request. The [create trigger](../infra/main.tf#L1051) allocates a
page number and [commits a batch](../src/core/cloud/process-new-story/process-new-story-core.js#L549)
containing the story, root page, opening variant, one document per outgoing
option, initial story statistics, and the processed marker. The processor
skips the author lookup for anonymous submissions, reads the author record
for an identified author, and creates a UUID record if it is missing. Use
roughly equal weights as a starting prior.

The opening variant write reaches both the [variant renderer](../infra/main.tf#L1164)
and the [visibility handler](../infra/main.tf#L1300). Story creation also
[triggers the contents index](../infra/main.tf#L1524). The
[index renderer](../src/core/cloud/render-contents/render-contents-core.js#L316)
reads up to 1,000 story statistics records, looks up story and root-page
metadata, and reads each root page’s variant collection to check for a visible
variant. It writes paginated HTML and requests cache invalidation. The index
work depends on both catalog size and the number of variants on those root pages. Its trigger is on story
creation, so the trace attributes this rebuild to starting a story. Measure
index reads and pages published separately from opening-page and author work.

### Report a story contribution for moderation

The [report handler](../src/core/cloud/report-for-moderation/report-for-moderation-core.js#L59)
checks the supplied variant and reporter identity. Its
[duplicate query](../src/core/cloud/report-for-moderation/run.js#L39) returns
at most one matching document. An accepted report adds one document to
`moderationReports`. A duplicate returns HTTP 409 after the query. Missing
fields exit before the query. The read and write are separate, so simultaneous
requests can race. The 50/50 prior covers well-formed attempts only.

The checked-in trigger wiring has no consumer on `moderationReports`. The
direct trace ends at report persistence. A later moderation decision is a
separate action. This catalog entry records resource use without proposing
that people pay to report content.

### Request a story contribution to review

The [deployed assignment wiring](../src/core/cloud/assign-moderation-job/index.js#L208)
uses a [collection-group query](../src/core/cloud/assign-moderation-job/assign-moderation-job-core.js#L861)
over all variants and a query for the requesting moderator’s prior ratings.
After identity and eligibility checks, it filters out already-rated variants
and ranks the remaining candidates in memory. Selecting a candidate writes
the assignment to the moderator record. An eligible request with no candidate
still incurs the reads. The initial even split covers eligible requests only.
Meter total variants and prior ratings read separately.

### Submit an approval or rejection

The [rating submission](../src/core/cloud/submit-moderation-rating/submit-moderation-rating-core.js#L399)
loads the moderator’s assignment, creates a rating, and clears the assignment
in a separate write. Measure partial failures between those writes. Requests
without an assignment exit before creating a rating.

The [rating create trigger](../infra/main.tf#L1088) reads the variant, moderator
reputation, and story root information. It can [update the variant’s statistics
and visibility](../src/core/cloud/update-variant-visibility/update-variant-visibility-core.js#L538),
causing the render and visibility handlers to run. Admin ratings can add a
visibility-lock write. If the rated variant is on the root page and its
calculated visibility crosses 0.5, the [update handler rebuilds the story index](../src/core/cloud/update-variant-visibility/update-variant-visibility-core.js#L656).
The equal prior covers accepted non-admin ratings with and without that index
rebuild. Track admin ratings and no-assignment outcomes separately. Measure
index work and ancestor propagation as separate effects of the rating.

### Open a moderation review

The [Dendrite browser flow](../src/core/browser/moderate.js#L304) tries to
load the current assignment first. The
[lookup](../src/core/cloud/get-moderation-variant/get-moderation-variant-core.js#L302)
reads the moderator record and, if referenced, the assigned variant.
A successful lookup reads the parent story for its title and queries the
variant's outgoing options. This part of the flow has no writes.

On HTTP 404, the [browser tries to assign a job once](../src/core/browser/moderate.js#L225)
and reloads the contribution if assignment succeeds. The cost can jump
from those few lookups to an all-variant scan, a read of the moderator's
rating history, an assignment write, and a second lookup. If the assignment
or second lookup fails, count the work already performed. The three
roughly equal weights are an initial prior for authenticated review opens.

The [rating UI](../src/core/browser/moderate.js#L357) automatically requests
the next assignment and loads it after saving a rating. Attribute that
follow-on work to the rating click when it starts there. Attribute replacement
work to opening a review when the initial load triggers it. In both cases,
the assignment catalog entry describes the reusable stage. Give each
observed execution one root action so aggregate estimates count it once.

### Browse the index and read a story contribution

Dendrite serves rendered HTML through a
[CDN-enabled Cloud Storage backend bucket](../infra/load-balancer.tf#L24).
Browsing opens the [published story index](../src/core/cloud/render-contents/render-contents-core.js#L1090).
Opening a story or following a choice to a published destination loads a
[published contribution](../src/core/cloud/render-variant/render-variant-core.js#L551).
Both can be served from the CDN cache or require an origin fetch. The main
HTML request follows the static route. Firestore reads, HTML generation,
storage writes, and cache invalidation from publishing belong to the action
that caused publication.

A choice without a destination opens the writing form. A choice marked
for rewriting can do the same. Loading the form and submitting new writing
are separate actions. Follow a choice to a published destination and open
a contribution from the index both use the same reading entry.

Use a 50/50 cache split as a provisional assumption for each reading action.
Measure the HTML response status, bytes, cache outcome, and origin fetches.
Track ancillary assets and browser actions separately until they can be
attributed to a navigation. The initial paths cover the main HTML request.

## December 7 modeled costs

The catalog now contains metered paths for 17 Dendrite user actions.
The scenario uses the dated [rate book](dendrite-intent-cost-rates.json),
the catalog path weights, and a 300% markup. The table shows direct cost
in microdollars, before markup, and candidate credits rounded up at the end.
Unit rates are representative list prices before free tiers, billing
credits, or commitments.

| User action                             | Direct cost (µUSD) | Candidate credits |
| --------------------------------------- | -----------------: | ----------------: |
| Access my author profile                |             11.444 |                46 |
| Start a story with its opening page     |             47.788 |               192 |
| Submit a page on an existing story      |             37.264 |               150 |
| Report a contribution for moderation    |              1.613 |                 7 |
| Request a contribution to review        |             35.375 |               142 |
| Submit a moderation rating              |             65.513 |               263 |
| Open a moderation review                |             25.734 |               103 |
| Browse the story index                  |              1.598 |                 7 |
| Read a story contribution               |              1.517 |                 7 |
| Browse alternate contributions          |              1.436 |                 6 |
| Read a public author page               |              1.274 |                 6 |
| View Dendrite statistics                |              1.274 |                 6 |
| Open the new story form                 |              1.598 |                 7 |
| Open the add-page or rewrite form       |              1.598 |                 7 |
| Read about, manual, or writer help      |              1.598 |                 7 |
| View credit packages                    |              3.463 |                14 |
| Check whether a credit purchase settled |              3.313 |                14 |

The form and help documents are deployed through the [static bucket
configuration](../infra/main.tf#L149). The [variant renderer](../src/core/cloud/render-variant/render-variant-core.js#L551)
links unpublished choices and rewrites to the page form. Submitting the
form starts the writing action. Polling its pending result belongs to that
submission. Poll counts, ancillary assets, individual HTTPS requests
uncaptured by the model, unresolved origin processing, and longer-term
retention still need measurement. An administrator can explicitly regenerate
the index, statistics, a variant, or an author page through the
[admin page](../infra/admin.html#L75). These are platform operations
when triggered by an administrator. A render triggered by writing or a
rating belongs to that user action. Sign-in is shared by multiple actions
and its standalone author UUID lookup is listed separately. The
package list and purchase status read Firestore. Creating checkout,
processing payment events, and requesting a refund depend on Stripe
and stay outside this Google-only cost scenario.

The scenario assumes 100 variants and ten prior ratings for a moderation
scan and ten stories with one root variant each for an index rebuild.
Function durations and render work are representative assumptions.
Confirmed operation counters and correlated production traffic are
needed to replace them. The 7-credit report figure measures cost and
does not propose charging for safety reports. Platform costs, including
the fixed load-balancer minimum, are excluded from direct cost.

Sources for the representative rates include
[Firestore operations](https://cloud.google.com/firestore/pricing),
[Cloud Run](https://cloud.google.com/run/pricing),
[Cloud Functions 1st generation](https://cloud.google.com/functions/pricing-1stgen),
[Cloud Storage operations](https://cloud.google.com/storage/pricing#operations-pricing),
and [Cloud CDN](https://cloud.google.com/cdn/pricing).
The function scenario uses 256 MiB and 400 MHz for 1st generation work and
1 vCPU and 256 MiB for the author lookup duration proxy. The low-volume
CDN scenario uses USD 0.08 per GiB of transfer and USD 0.01 per GiB of fill.
Daily scheduled prices continue to use reconciled evidence. These
modeled costs are reproducible scenarios for comparison.

Replay from the repository root:

```bash
jq -n --arg sourceCommit "$(git rev-parse HEAD)" \
  --slurpfile models docs/billing-intent-catalog.json \
  --slurpfile rateBook docs/dendrite-intent-cost-rates.json \
  '$rateBook[0] + {sourceCommit:$sourceCommit,estimates:[$models[0].intents[]|{intentId,paths}]}' |
  node scripts/publish-dendrite-shadow-prices.js
```

## Measurement and price model

Issue an opaque action ID at submission and carry it into the submission
document and downstream effect records. For each stage report the action ID,
path, stable work or event ID, execution attempt, outcome, and meter
quantities. Count repeated deliveries as separate resource usage when they
actually ran, while deduplicating duplicate telemetry for the same execution.
Avoid recording page text, credentials, or raw user identifiers. Count batch
writes per document, query results per billable document, and function work
from measured billed duration. Track skipped triggers and failed attempts.
Use a correlated event stream or sampled logs before introducing a Firestore
write for every measurement.

A root HTTP response is an acknowledgment for writing a page. Use the async
completion and an observation window to distinguish settled samples from work
whose triggers are still in flight. Track missing correlations and late events
before trusting the totals. Attributable failure and retry costs belong in the
numerator when estimating cost per successful action, with the successful
action count as the denominator.

Keep raw metered quantities apart from price. Compute observed path frequency
and mean quantities per path, then calculate the expected cost from dated
Google Cloud rates. Start with a running mean or an exponentially weighted
mean when costs drift. Keep sample size and tail summaries alongside the
average. For page submission, first examine outgoing options, ancestor depth,
and author variant count as predictors. A Kalman filter is an option if a
latent-cost model and its noise assumptions improve prediction on held-out
observations.

Publish one flat credit price per action when a daily snapshot takes effect.
As a first step, collect and compare estimates without enabling new charges.

## Daily shadow snapshot

`node scripts/publish-dendrite-shadow-prices.js [history-directory]`
takes one JSON object with `valuationDate`, `sourceCommit`, `rates`, and
`estimates`. Each estimate supplies an `intentId` and the calculator's
`paths` array. The command emits one JSON snapshot for the UTC day starting
on `valuationDate`. Markup defaults to 10,000 basis points. The snapshot
retains its rates, path quantities and weights, and source commit so the
calculation can be replayed. Actions without estimates are listed explicitly.

Supply an existing local history directory to publish the JSON under its
valuation date. Publishing the same bytes again succeeds. A different
snapshot for the same date fails and leaves the original intact. Run the
command without a directory to preview. The scheduled job still needs a
durable destination and measured inputs.

## Report shadow observations

The deployed report handler emits a structured
`dendrite.intent.observation` event after each handler attempt. Its random
`attemptId` identifies that execution. A successful lookup or write sets
its corresponding completion flag. The status identifies accepted,
duplicate, and rejected responses. A null status records an attempt that
threw before a response was sent. The event includes elapsed handler time
in milliseconds. The payload omits report content, identifiers from the
request, and errors.

Treat elapsed time as a latency observation and completed calls as lower
bounds. A Firestore call that fails at the client may still spend resources,
and handler latency excludes startup and middleware. Pricing from these
events still requires reconciliation with billed usage. The handler emits
one event per execution, including a new attempt ID for a repeated request.

Use `node scripts/summarize-dendrite-report-observations.js YYYY-MM-DD` with
a JSON array of report observations from Cloud Logging. The summary uses a
UTC window and omits attempt IDs. Identical event deliveries count once
and conflicting observations stop the run. The accepted and duplicate
counts can be compared to the catalog's initial even split. Rejected and
unresolved attempts stay visible alongside the completed-call totals.

For durable history, pass a `gs://bucket/prefix` destination instead of a
local directory. The publisher uses Cloud Storage's generation-zero
precondition to create each date's object. If a write fails, it accepts
a retry only when the stored object matches byte for byte. Give the
scheduled publisher permission to create and read snapshot objects.

Production Terraform defines the private history bucket
`gs://<project-id>-dendrite-shadow-prices` and the
`dendrite-shadow-prices` publisher service account. The account has
create and read access scoped to that bucket. Use it for the scheduled
publisher once the measured pricing inputs are available.

For measured pricing, replace an estimate's `paths` with `observed`,
containing `observationDate` (an earlier UTC date),
`successfulIntents`, and `usage` (reconciled total quantities by meter).
Include resource usage from attributable failures and retries in the totals.
The default markup is 300% (30,000 basis points) from the December 7,
2026 UTC price window, so the marked-up price
is four times the direct cost before rounding.
Earlier valuation dates retain the 100% default for reproducible replay.
The publisher divides the marked-up total USD cost by the successful action
count, then converts to credits and rounds up once. It stores the totals
and denominator so the mean can be reproduced without rounding meter counts.
Report completion flags and handler latency still need reconciliation before
they can supply these measured pricing inputs.

Cloud Scheduler invokes the private Dendrite price publisher at 23:17 UTC.
The function uses the original scheduled timestamp to target the next UTC
day, including on retries. It reads `inputs/YYYY-MM-DD.json` from the private
history bucket, verifies the billing reconciliation, and creates
`prices/YYYY-MM-DD.json`. A byte-identical repeat succeeds and a conflicting
snapshot fails. The snapshot records the SHA-256 digest of the input bytes
alongside the rates and usage totals.

The scheduler identity can invoke the function. The function runs as the
dedicated publisher identity with object read and create permissions on
the history bucket. Daily publication requires reconciled input for the
target date. Missing or invalid input fails without writing a snapshot.

## Story creation shadow observations

New story submissions store a random `shadowIntentId` alongside the
submission. The enqueue and processor stages log this value as
`correlationId`, plus a fresh attempt ID per execution. The enqueue
observation records the completed Firestore write. The processor
observation records whether the handler returned and its latency.
A returned handler can include an already-processed submission.
A submission created before correlation was added still processes
normally. The observations omit submission IDs, author IDs, and
submitted text. Consumer-side batch counts and the downstream renders
still need to be joined for a complete story price.

The story processor copies this correlation ID to the created story
document. The contents index's Firestore creation trigger logs a
`render-contents` attempt under that same ID. It reports whether the
handler returned and its latency. Direct index rebuilds and old story
documents have no story creation ID. Index read and write counts still
need their own instrumentation.

Processor events include `attemptedWrites`, the number of queued
document writes passed to Firestore commits, and `confirmedWrites`,
the number from commits that resolved. A failed commit leaves its
attempted writes visible without treating them as confirmed. Attempts
that skip an already-processed submission have zero batch writes.
These counters exclude internal SDK retries and Firestore reads.

Use `node scripts/summarize-dendrite-story-observations.js YYYY-MM-DD CUTOFF`
with a JSON array of start-story observations. Supply a cutoff such as
`2026-12-04T00:00:00.000Z` to allow a full extra day for background work
after December 2. The summary anchors on enqueue attempts within the
observation date and joins later processor and index observations until
the cutoff. Identical deliveries count once. Distinct attempts contribute
their runtime and any write counts. Missing stages and older processor
events without write counts remain explicit. The output omits attempt
and correlation IDs. It covers the observed stages only and is not yet a
reconciled pricing input.

Correlated index rebuilds also report successful Cloud Storage object
writes and their HTML bytes, along with attempted and accepted CDN
invalidation requests. The daily story summary includes these totals
and counts older rebuild attempts that lack the fields. These counts
cover output operations at the application boundary. Firestore reads
and provider retries still require measurement.

Index rebuilds record completed Firestore point lookups and queries
separately from returned documents. The lookup count includes a missing
document, and a query that returns zero documents still counts as a
query. The daily summary identifies observations that predate these
counters. These measurements do not include index entries, retries
internal to the SDK, or Firestore billing adjustments.

The ephemeral GCP test probes the deployed report endpoint with GET.
The handler returns HTTP 405 before touching Firestore. The test
checks Cloud Logging using the exact function execution ID and verifies
that the report shadow event records zero completed data operations.
This confirms log delivery for the deployed code path. Real report
traffic is still needed for measured costs.

On December 2, the ephemeral report function emitted a 405 observation
for the exact execution of a non-mutating probe. Synthetic POST requests
also produced accepted and duplicate observations. The daily summary
counted five attempts, four completed lookups, and three completed writes.
One earlier replay was accepted before a later replay returned 409, so
these observations establish log delivery and aggregation only. Use
production observations and reconciled usage for the pricing baseline.

After Playwright, the ephemeral GCP release test submits a synthetic
story to the disposable database. It checks the database name before
writing and joins logs from enqueue, processing, and the contents
index on the opaque correlation ID. The probe requires confirmed
processor writes and a completed contents query. It establishes
measurement for those stages in GCP. The synthetic story is subject
to the existing environment teardown.

## Observed Dendrite reader traffic

The reader summary consumes a JSON array from the production load balancer.
Project only timestamp, log identity, request method, URL, status and byte
counts, plus the CDN status and parent request ID. The command discards
URLs and IDs and emits daily totals by action. It counts logged CDN child
requests separately from the browser and crawler requests that prompted
them. The response classes distinguish direct cache service, cache
revalidation, and responses from the backend.
[Cloud CDN logging](https://docs.cloud.google.com/cdn/docs/logging)

Run `node scripts/summarize-dendrite-reader-observations.js YYYY-MM-DD`
with the projected JSON on standard input. Check the returned input row
count against the export limit before interpreting a daily sample.

On December 1 UTC, 358 of 363 logged index requests were cache hits
validated with the origin. Four got responses from the backend and one
was served directly from cache. For logged contribution requests, 370 of
403 got responses from the backend and 33 were revalidated. These
observations differ from the initial 50/50 path assumption. They include
automated traffic and missing-page responses, with no identity tracking.
Convert the response classes and bytes to billed meters before pricing.

The December 3 UTC sample had 362 revalidated hits and three backend
responses across 365 index requests. Contribution pages had seven
direct cache hits, 44 revalidations, and 531 backend responses across
582 requests. Alternate lists had ten direct hits, 102 revalidations,
and 162 backend responses across 274 requests. As on December 1, the
index typically revalidated while contributions typically reached the
backend. The standard collector observed one statistics page request,
zero public author page requests, and zero correlated story submissions
for this window. These counts describe the logged delivery paths and
need billing reconciliation before they support a daily price.

For a reader preview, pass a JSON object with `summary`, `valuationDate`,
`sourceCommit`, and `rates` to
`node scripts/prepare-dendrite-reader-price-preview.js`. Pipe its JSON
output to the daily publisher in preview mode. Include
`httpRequest.cacheLookup` in the projected Cloud Logging query.
The model uses logged cache lookups, bytes delivered from cached
responses, and logged cache-fill bytes. Its denominator is the count
of 2xx and 304 responses. Scheduled publication requires an explicit
`reconciled-billing` basis. The partial CDN preview is ineligible for
publication.

For the December 2 valuation using December 1 observations, illustrative
rates of USD 0.0075 per 10,000 lookups, USD 0.08 per GiB served, and USD
0.01 per GiB filled produced a 3-credit candidate for each action at
100% markup. The transfer rates assume a low-volume Europe pricing
scenario. This omits other charges, including origin operations,
non-cache egress, regional differences, and shared load balancer cost.

The fixed global forwarding-rule minimum (SKU `DEE3-C42E-3E4D`) is
platform overhead. Retain the charge in the aggregate billing evidence
and exclude it from per-action prices. Variable load-balancer data
processing and transfer can enter an action price when the charge can
be linked to the serving resource and attributed to the action.
[Cloud CDN pricing](https://cloud.google.com/cdn/pricing)

Use `bash scripts/collect-dendrite-reader-observations.sh YYYY-MM-DD PROJECT`
to collect a completed UTC day from production without saving the raw
request logs. The command projects the fields used for aggregation and
emits the same aggregate JSON. It fails before emitting a summary when
the query reaches its row limit or Cloud Logging returns an error.

Prepare scheduled input with
`node scripts/prepare-dendrite-reconciled-price-input.js`. Supply approved
billed meter quantities, a dated billing evidence reference, the per-action
allocations and successful counts, and any unallocated remainder. The
builder rejects overlapping allocations that exceed billed totals and
requires every billed quantity to be accounted for. The scheduled job
rechecks that balance. History preserves the original reference, billed
totals and unallocated remainder alongside the prices. The allocation step
still needs verified billing exports and attributable meter quantities.

Use `bash scripts/capture-dendrite-reader-billing-evidence.sh PROJECT TABLE YYYY-MM-DD CUTOFF`
to collect billing, reader, and correlated writing summaries with one
exclusive UTC cutoff. It uses billing `export_time` and Cloud Logging
`receiveTimestamp`, records source hashes, and emits aggregate counts.
Writing stages can be linked after the usage day through the cutoff. Retain the JSON as
the source for replay because provider retention and late corrections can
affect future queries.

For a daily run, use
`bash scripts/capture-dendrite-scheduled-billing-evidence.sh PROJECT TABLE SCHEDULED_AT`.
It takes the original UTC schedule timestamp, selects the latest full
usage day that ended at least 24 hours earlier, and records the next
UTC date as the valuation date. This buffer reduces partial export risk.
The billing and telemetry still need to reconcile before publication.

Use `bash scripts/collect-dendrite-billing-usage.sh PROJECT TABLE YYYY-MM-DD`
to inventory the detailed export for a completed UTC usage day. Pass the
fully qualified `gcp_billing_export_resource_v1_*` table. The command groups
regular rows by resource, SKU, location, pricing unit, and currency. It
preserves fractional quantities and local and USD charges before credits
as decimal strings. It divides each row by Google’s usage-row conversion
rate before summing, rejects missing or invalid rates, and records the
rate range and latest export timestamp in each group. This yields USD for
the usage day. Any conversion between USD valuation dates is separate. Its optional
fourth argument sets the maximum billed bytes, defaulting to 5 GiB.
The optional fifth argument is an exclusive UTC export timestamp. Pass
and record it to replay a particular publication cutoff. Each output row
records the cutoff. The optional sixth argument filters by exact
`resource.global_name`. Pass the production database resource to
collect Firestore evidence without mixing in ephemeral test usage.
On December 3 UTC, detailed export SKU `4762-E550-B5D2` recorded 5,868
project-wide CDN lookups with no resource identifier. Recognized Dendrite
reader actions logged 1,222 cache lookups for the same day. The difference
includes 4,623 lookup flags on unclassified GET requests and ten on
HEAD requests in the same load balancer logs. Counting all three groups
gives 5,855 logged lookups, 13 fewer than the project bill. A separate
project log query found no lookup flags on other URL maps that day.
There were 451 lookup flags on logged origin subrequests. Counting them
as independent lookups would exceed the 13-count residual.

For December 4 UTC, the captured export had 4,153 billed lookups and
a latest export timestamp of December 5 at 07:12:38 UTC. The matching
logs contained 1,093 classified and 3,217 unclassified top-level lookup
flags. The 157 excess flags rule out allocating every logged lookup
against that export snapshot. Recheck export lag before interpreting
the difference as a mismatch in meter semantics. The midnight cutoff
contained 3,034 December 4 lookups. Another 1,119 appeared in the export
by 07:12:38 UTC, confirming that same-day totals are incomplete.
The December 3 logs also carried 45,258,271 bytes in cache-served
responses and 4,724,856 fill bytes across classified and unclassified
top-level requests. The matching project bill reported about 0.04563
GiB of CDN transfer and 0.00481 GiB of CDN fill across regional SKUs.
The response-size counter is not yet a verified measure of billed
transfer bytes, and these aggregates cannot assign a region-specific
rate to an action. All 5,855 top-level December 3 rows in the location
projection carried a cache ID, covering those same byte totals. Cloud CDN
documents the prefix as the cache location. The export's location field
was `global` for all matching SKUs, while the SKU descriptions identified
the geographic charge. Use the cache location prefix for aggregate
comparisons and retain a separate bucket for unknown locations. A cache
location does not by itself establish the billed destination. The
collector emits only the three-letter location or `unknown`, grouped by
action. December 3 produced 38 location groups and preserved the original
lookup, cache-served, and fill totals.
[Cloud CDN logging fields](https://docs.cloud.google.com/cdn/docs/logging)

Google also charges CDN transfer out on cacheable misses. The collector
reports response bytes from backend responses with a positive cache fill
separately. December 3 had 3,641,151 such bytes. Added to the cached
response bytes, this yields 48,899,422 observed bytes versus about
49.0 million billed transfer bytes. A positive fill is an observation
signal, and the remaining difference and regional attribution still need
verification. Google defines the billing destination by where traffic
leaves its network.
[Cloud CDN pricing](https://cloud.google.com/cdn/pricing)

Grouping December 3 cache location codes ARN, BRU, DUB, FRA, GRQ, LBG,
LHR, LPP, MAD, MIL, TRN, WAW and ZRH as a Europe proxy gives 19,304,302
candidate transfer bytes and 1,993,573 fill bytes. The Europe transfer
SKU `2A8D-245C-0E0B` and Europe intra-region fill SKU `2369-E523-6E72`
reported approximately 19,348,431 and 2,031,889 bytes, respectively.
The regional comparison leaves roughly 44,129 transfer bytes and
38,316 fill bytes unexplained. Keep them unattributed. The grouping
cannot establish the billing destination for an individual request.
[Cloud CDN cache locations](https://docs.cloud.google.com/cdn/docs/locations)

Run `node scripts/compare-dendrite-cdn-bytes.js BILLING_JSON READER_JSON MAPPING_JSON`
to replay this comparison. Supply an array with `meter` (`transfer` or
`fill`), `serviceId`, `skuId`, and `locations` for each SKU. The command
rejects repeated SKUs and overlapping locations for the same meter.
It sums the exported GiB decimals before rounding to the nearest byte,
and reports the signed difference with the observed byte counts. The
result records its cache-location proxy basis and is diagnostic input.

The same Europe mapping on December 4 gave 6,350,407 observed transfer
bytes against 5,831,925 billed, and 450,691 observed fill bytes against
432,961 billed. The available export does not support allocating all
observed bytes. Check export freshness before applying any regional rate.
Cloud Monitoring's global HTTP load-balancer byte metrics offer client
country and proxy continent for an independent comparison. Lorandil's
metric descriptor request returned HTTP 403, so these labels are not yet
verified against production metrics.
[Global load balancer logging and monitoring](https://docs.cloud.google.com/load-balancing/docs/https/https-logging-monitoring)

Run `node scripts/reconcile-dendrite-cdn-lookups.js BILLING_JSON READER_JSON`
to compare lookup counts for the same UTC day. The output preserves
per-action counts, observed unclassified lookups, and any unexplained
billed remainder separately. It rejects a sample when the logs exceed
the billed total. This checks quantity conservation for the lookup SKU.
The mapping from log flags to the billed meter and the remaining billed
meters still need verification before publication.

The December 4 detailed Firestore export identified the production
database separately from each ephemeral test database. The production
database had 1,150 billed read operations under SKU `F6FA-8D85-B06E`.
The captured entity-write SKU `06D7-EF92-490A` had rows for four
ephemeral databases and no row for the production database. The
production action logs yielded no correlated writing observations.
Exclude ephemeral usage. Keep production reads unattributed until
matching action evidence exists.

Resource-level totals identify meters for reconciliation. Shared and
unattributed groups must remain visible in the allocation evidence.
[Detailed billing export schema](https://docs.cloud.google.com/billing/docs/how-to/export-data-bigquery-tables/detailed-usage)

Three additional static reading actions share the same CDN delivery
boundary. **Browse alternate contributions** opens the
[page's alternate list](../src/core/cloud/render-variant/render-variant-core.js#L891).
**Read a public author page** opens the
[rendered profile object](../src/core/cloud/render-author/render-author-core.js#L24).
Author UUID retrieval is a separate action. **View Dendrite statistics**
opens the [published statistics object](../src/core/cloud/generate-stats/generate-stats-core.js#L553).
Scheduled statistics rendering belongs to shared work, while opening the
published page is attributable to the request. The reader collector now
reports these three routes separately.

For an operator replay, use
`bash scripts/publish-dendrite-shadow-day.sh PROJECT YYYY-MM-DD`.
Pass the same explicit UTC valuation date on every retry. The command
downloads the dated input, verifies the evidence and reconciles the
totals again, then attempts a create-only upload.

Page submission and processing now emit `write-story-page` observations.
The submission's opaque correlation ID links the enqueue and processor
attempts. Batch counters cover commits from the page processor. Standalone
writes, reads, and downstream renders still need their own measurements.

Pass `write-story-page` as the third argument to the correlated story
summarizer for page-writing observations. Supply only logs for that
action. The summary joins enqueues and processor attempts through the
same cutoff and omits the index counters, which belong to start-story.

For production writing observations, run
`bash scripts/collect-dendrite-writing-observations.sh YYYY-MM-DD CUTOFF INTENT PROJECT`.
The cutoff must have elapsed and include the full UTC enqueue day.
The collector projects only the shadow fields and passes them in memory
to the correlated summarizer. Saturated exports fail before aggregation.

Page processor counters now include standalone processed-marker
updates. Older processor observations count batch writes only. A
failed standalone update contributes an attempted write without a
confirmed write.

New variants carry the originating writing action and its opaque
correlation ID. The variant trigger observes the creation event and
ignores this metadata on later updates and deletes. The daily summary
includes the initial trigger stage. Renderer-side resource counts and
renders caused by subsequent writes still need attribution.

Initial variant-render observations now record attempted and confirmed
Firestore writes and successful Cloud Storage object writes and HTML
bytes. The daily summary records partial work from failures and flags
older render observations without counters. Reads and later render
cascades still need separate measurement.

## Daily funding boundaries

The nine handler actions use the day's published quote. Reconciled entries
take precedence. For missing handler observations the publisher models the
catalog paths using the dated USD rate book, retaining the model digest and
rate date alongside the reconciled input digest. The rate book is a fixed
scenario and needs updating as supplier rates change. Existing snapshots
remain immutable. A rounded price of seven credits or less is free and uses
neither purchased credits nor marketing funds. Eight credits is the first
chargeable price. The reader applies this policy to older snapshots too.

The moderation catalog describes the whole click. At settlement the review
read, assignment and rating have independent keys. The modeled rating excludes
the next assignment and review, and a missing review releases its reservation.
Each distinct purchase-status poll also gets its own quote. The isolated test
uses a free poll fixture, so review polling costs before enabling billing.

Eight public CDN routes contribute aggregate observations only. The bucket
serves them directly without an authenticated handler or a reservation step.
A CDN cost estimate does not authorize an individual debit.

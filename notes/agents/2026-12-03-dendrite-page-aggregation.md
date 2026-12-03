# Page-writing observation aggregation

Reuse the UTC enqueue cohort and attempt deduplication for page writes.
Require the requested intent to match each observation. Page writes
currently have enqueue and processor observations, so their summary
exposes only measured stages.

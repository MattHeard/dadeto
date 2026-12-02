# Moderation report shadow observations

The report handler has a bounded lookup and write with no registered
downstream trigger. Measure completions at the awaited calls so a failed
response can retain evidence of a completed write. Keep unknown billing
on failures explicit and use the randomly generated attempt ID to
deduplicate repeated log deliveries.

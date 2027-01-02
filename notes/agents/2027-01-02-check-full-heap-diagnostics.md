# Heap diagnostics in full-check reports

The failed check for `dadeto-znap` reported a unit shard failure. The captured
log also contained serialized passing test names about heap exhaustion. The
reporter searched the whole log for those phrases and diagnosed an out-of-memory
crash.

The report boundary now looks for a V8 fatal diagnostic on one line of an
aggregate log, including the `[test][stderr]` prefix added by the full-check
runner. It still recognizes an explicit runner reason or a standalone
heap diagnostic supplied as the entire log. The regression covers a Jest result
with passing test names and an asserted error string, plus actual fatal
diagnostic lines.

When diagnosing a coverage report, check the runner's failure reason and find
the originating process diagnostic before interpreting a phrase in test output.

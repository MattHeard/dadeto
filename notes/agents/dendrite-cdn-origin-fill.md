# Dendrite CDN origin fill attribution

The December 3 UTC replay at the December 5 07:13 UTC cutoff previously
left 442,676 billed cache-fill bytes unexplained. Origin subrequests
reported 442,675 bytes whose parent requests reported zero fill. Join a
child to its unique parent within the same log and observation window.
Keep unmatched or overlapping child fill in the unresolved diagnostic
and exclude child requests from the lookup and success denominators.

Replay with `bash scripts/collect-dendrite-reader-observations.sh 2026-12-03 irien-465710 2026-12-05T07:13:00Z`.
The expected sum of intent and unclassified fill is 5,167,531 bytes,
which agrees with the location rollup and is one byte below the billing
export. Regional rates and the other pricing meters still require
independent evidence.

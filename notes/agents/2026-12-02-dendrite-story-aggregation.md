# Story observation aggregation

Anchor each daily cohort on enqueue observations. A processor or render
can run after midnight, so join through an explicit cutoff. Keep missing
stages and missing write counts separate from zero confirmed writes.

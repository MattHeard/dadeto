# Daily Dendrite shadow snapshot

Reused the existing fixed-point calculator so the daily and interactive
estimates round credits the same way. Local history uses a create-only
hard link after writing the complete snapshot on the same filesystem.
A cloud publisher needs equivalent create-only semantics.

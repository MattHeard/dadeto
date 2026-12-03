# Page submission telemetry

Reuse the story enqueue and processing observers for page writing.
The event intent ID distinguishes the two operations. The page processor
can issue standalone writes alongside batches, so batch counters alone
cannot be used as the full price input.

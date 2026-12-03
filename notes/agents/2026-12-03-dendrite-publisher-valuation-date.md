# Explicit publisher valuation date

The daily publisher originally derived its date from a GitHub run timestamp.
The scheduler now computes the date and supplies it to the publisher. A future
GCP scheduler can pass the same date through retries, including after midnight.
Exercise the dated input and output paths with the storage CLI stub.

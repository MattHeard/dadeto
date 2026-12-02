# Cloud Storage shadow price history

Use a generation-zero precondition on writes to dated object names.
A retry can receive a write error even after an earlier attempt stored the
snapshot. Read back the object and accept only identical bytes. Keep
the daily publisher's history bucket private and its identity scoped
to object creation and reading.

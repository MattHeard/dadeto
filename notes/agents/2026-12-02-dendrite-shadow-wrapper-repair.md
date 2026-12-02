# Shadow telemetry wrapper repair

The aggregate gate caught code growth in four non-core wrappers and
untyped Firestore callback arguments. Move telemetry behavior into typed
core factories and leave runtime clocks, loggers, and effect adapters at
the entrypoints. Verify the wrappers, JSDoc types, and generated function
packages before evaluating cloud observations.

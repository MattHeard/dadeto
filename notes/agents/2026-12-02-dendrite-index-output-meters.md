# Index rebuild output measurements

The renderer shares its effect adapters across invocations. Scope the
counters to the correlated create trigger so an overlapping HTTP rebuild
does not contribute to a story creation sample. Count object bytes
only after a save succeeds and distinguish attempted invalidation calls
from API responses that accepted them.

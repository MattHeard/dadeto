# Dendrite history infrastructure

Dendrite's static website bucket serves public HTML. Price history gets
its own production-only bucket with public access prevention and a
dedicated object creator and viewer. Keep the generation precondition
in the publisher to handle concurrent attempts.

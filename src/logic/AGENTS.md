# Logic namespace routing

Follow the repository router, `CLAUDE.md`, and the shared coding/review practices
in `src/core/AGENTS.md` during the incremental migration. Acceptance and current
scope live in `docs/architecture/typed-logic-migration.md` and the owning bead.

- `core/` contains precisely typed trusted computation. Preserve meaningful
  domain/state decisions; remove argument guards only after tracing typed callers.
- `boundary/` contains pure total parsers with explicit untrusted input and typed
  outcomes, including acceptance, coercion, default and failure semantics.
- Follow [Parse, don’t validate](../../docs/architecture/typed-logic-migration.md#parse-dont-validate).
  Encode established invariants in the parser’s success type so core can use
  the parsed value without repeating those checks.
- Fallible parsers must return discriminated unions. Default to
  `{ ok: true, value: T } | { ok: false, error: E }` for binary outcomes.
  See [Parser outcomes](../../docs/architecture/typed-logic-migration.md#parser-outcomes)
  for domain-specific variants and infallible parsers.
- Follow [interface-first module design](../../docs/architecture/typed-logic-migration.md#interface-first-module-design).
  Prefer deep modules with small, precise public interfaces. Keep helpers
  private until callers need them. Boundary and core files need no one-to-one pairing.
- Keep platform/framework imports in integration code. Supply platform operations
  through explicit dependencies and the existing AllowEffects boundaries; do not
  mint permission tokens in logic.
- Run all four 100% coverage gates and scoped mutation evidence for moved logic,
  plus the required local aggregate and authoritative full CI. A path move must
  update actual callers, quality-tool discovery and focused harness dependencies.
- Mirror source paths where practical. Update consumers and verify packaged imports. Historical module URLs may change. See [Deployment paths](../../docs/architecture/typed-logic-migration.md#deployment-paths).
  Do not leave legacy forwarding source or copy exclusions to the new namespace.

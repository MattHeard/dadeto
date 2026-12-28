# Direct imports for August fulfillment toys

The 22 single-export modules forwarded an existing function unchanged. The blog
loader already uses both the module URL and the named export, so several toys
can share an implementation module. The blog metadata, fulfillment composer and
tests now import those modules directly. The old module URLs are retired.

The August toy suites and coverage matrix passed (392 tests). After building
the site, I loaded all 22 named functions using the paths in public/blog.json
and compared their function source with the old exports. All matched.
Multi-export wrappers with renamed helpers need separate caller checks.

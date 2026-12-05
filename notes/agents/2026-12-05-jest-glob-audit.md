# Jest coverage dependency audit

The existing glob override covered newer ranges while the coverage plugin's
old test-exclude still pulled glob 7. A narrow test-exclude override lets the
coverage plugin resolve the patched glob. Verify the dependency tree, npm
audit, and instrumented Jest runs after changing it. Remove the override when
Jest's dependency chain selects a patched glob without it.

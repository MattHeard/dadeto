The deployment identity cannot analyze inherited IAM. The operator ran
the metadata check in Cloud Shell and all six policies matched. Only the
legacy and webhook secrets still granted shared access. All active routes
use dedicated accounts. Remove only those two bindings and preserve pins
for the two-stage rollback in docs/billing-hardening-runbook.md.
Check the shared column independently of the workflow conclusion when
IAM analysis is unavailable to CI.

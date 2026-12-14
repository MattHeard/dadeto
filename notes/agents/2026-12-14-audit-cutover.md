# Reconciliation identity

The release metadata check (49236859064) confirmed audit version 1 and
the direct accessor binding. Keep readiness and webhook pins in the map.
A fresh report from before deployment cannot validate the new identity.
Compare the next scheduled audit timestamp with the deployed function
update time, check the deployed secret reference, and confirm no suspension.

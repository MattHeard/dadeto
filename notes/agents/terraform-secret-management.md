# Terraform secret management

The Google provider 6.49.2 refresh path in flattenSecretManagerSecretVersionPayload
can call the access endpoint even for a synthetic placeholder. Setting the
write-only value and a nonzero revision skips that read. Keep the revision
when refactoring and increment it for a changed placeholder. Drain older test
states before removing Admin. The bootstrap mock tests check generated IAM
bindings. Only a deployment and cleanup after revocation exercise enforcement.
See [the operator procedure](../../infra/bootstrap/secret-management/README.md).

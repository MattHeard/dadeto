# Beta purchase switch

The production billing switch previously enabled charging for Author UUID
lookups as well as enabling checkout. The function now uses its dedicated
Terraform switch, which defaults to false. The GCP test workflow explicitly
enables that dedicated switch to keep exercising the usage charging path.

The Author UUID and production workflow Jest suites passed 12 tests.
Terraform formatting passed for infra/functions-v2.tf.

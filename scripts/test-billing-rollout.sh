#!/usr/bin/env bash
# Evaluate the real routing expressions without a backend, provider or credentials.
set -euo pipefail
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
cp infra/billing-rollout.tf "$fixture/"
cat > "$fixture/inputs.tf" <<'HCL'
variable "environment" { default = "prod" }
variable "stripe_secret_key_version" { default = 9 }
variable "stripe_webhook_secret_version" { default = 7 }
locals {
  runtime_secret_names = { stripe_secret_key = "shared", stripe_webhook = "signing", openai_api_key = "keep" }
}
HCL
cat > "$fixture/routes.tftest.hcl" <<'HCL'
run "baseline" {
  command = plan
  assert {
    condition = alltrue([for k, r in local.billing_routes :
      !r.dedicated && r.secret == (k == "webhook" ? "signing" : "shared") && r.version == (k == "webhook" ? 7 : 9)])
    error_message = "Default routes must preserve both secrets and pins."
  }
}
run "partial" {
  command = plan
  variables { billing_runtime_versions = { checkout = 1, webhook = 3, audit = 2, refunds = 5 } }
  assert {
    condition = alltrue([for k, r in local.billing_routes :
      r.dedicated == (k != "readiness") &&
      r.secret == lookup({ webhook = "signing", readiness = "shared" }, k, "dadeto-stripe-${k}-key-prod") &&
      r.version == { checkout = 1, webhook = 3, audit = 2, refunds = 5, readiness = 9 }[k]])
    error_message = "Each component must switch independently."
  }
}
run "readiness" {
  command = plan
  variables { billing_runtime_versions = { readiness = 4 } }
  assert {
    condition = local.billing_routes.readiness.dedicated && local.billing_routes.readiness.secret == "dadeto-stripe-readiness-key-prod" && local.billing_routes.readiness.version == 4
    error_message = "Readiness needs its own pinned key."
  }
}
run "sandbox" {
  command = plan
  variables {
    environment = "test"
    billing_runtime_versions = { checkout = 1 }
  }
  assert {
    condition = length(local.billing_versions) == 0 && local.billing_routes.checkout.secret == "shared"
    error_message = "Sandbox must ignore production overrides."
  }
}
run "retired" {
  command = plan
  variables {
    environment = "prod"
    retire_shared_stripe_access = true
    billing_runtime_versions = { checkout = 1, webhook = 2, audit = 1, refunds = 1, readiness = 1 }
  }
  assert {
    condition = length(local.runtime_accessor_names) == 1 && local.runtime_accessor_names.openai_api_key == "keep"
    error_message = "Unexpected shared grants for retired."
  }
}
run "restore_first" {
  command = plan
  variables {
    environment = "prod"
    retire_shared_stripe_access = false
    billing_runtime_versions = { checkout = 1, webhook = 2, audit = 1, refunds = 1, readiness = 1 }
  }
  assert {
    condition = length(local.runtime_accessor_names) == 3 && local.runtime_accessor_names.openai_api_key == "keep"
    error_message = "Unexpected shared grants for restore_first."
  }
}
run "incomplete" {
  command = plan
  variables {
    environment = "prod"
    retire_shared_stripe_access = true
    billing_runtime_versions = { checkout = 1, webhook = 2, audit = 1, refunds = 1 }
  }
  assert {
    condition = length(local.runtime_accessor_names) == 3 && local.runtime_accessor_names.openai_api_key == "keep"
    error_message = "Unexpected shared grants for incomplete."
  }
}
run "sandbox_grants" {
  command = plan
  variables {
    environment = "test"
    retire_shared_stripe_access = true
    billing_runtime_versions = { checkout = 1, webhook = 2, audit = 1, refunds = 1, readiness = 1 }
  }
  assert {
    condition = length(local.runtime_accessor_names) == 3 && local.runtime_accessor_names.openai_api_key == "keep"
    error_message = "Unexpected shared grants for sandbox_grants."
  }
}
run "invalid_version" {
  command = plan
  variables { billing_runtime_versions = { audit = 1.5 } }
  expect_failures = [var.billing_runtime_versions]
}
run "unsupported_component" {
  command = plan
  variables { billing_runtime_versions = { unknown = 1 } }
  expect_failures = [var.billing_runtime_versions]
}
HCL
terraform -chdir="$fixture" test -no-color

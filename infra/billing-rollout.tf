variable "billing_runtime_versions" {
  description = "Production components to migrate, mapped to pinned Secret Manager versions. Omit a component to retain its current shared runtime."
  type        = map(number)
  default     = {}
  nullable    = false
  validation {
    condition = alltrue([for component, version in var.billing_runtime_versions :
      contains(["checkout", "webhook", "audit", "readiness", "refunds"], component) &&
      try(version >= 1 && floor(version) == version, false)
    ])
    error_message = "Use checkout, webhook, audit, readiness or refunds with positive integer secret versions."
  }
}

locals {
  billing_versions = var.environment == "prod" ? var.billing_runtime_versions : tomap({})
  billing_routes = {
    for component in ["checkout", "webhook", "audit", "readiness", "refunds"] : component => {
      dedicated = contains(keys(local.billing_versions), component)
      secret = component == "webhook" ? local.runtime_secret_names.stripe_webhook : (
        contains(keys(local.billing_versions), component) ? "dadeto-stripe-${component}-key-prod" : local.runtime_secret_names.stripe_secret_key
      )
      version = lookup(local.billing_versions, component, component == "webhook" ? var.stripe_webhook_secret_version : var.stripe_secret_key_version)
    }
  }
}

variable "retire_shared_stripe_access" {
  description = "Remove shared Stripe grants only after every production route has been verified."
  type        = bool
  default     = false
  nullable    = false
}

locals {
  retire_shared_stripe = var.retire_shared_stripe_access && alltrue([for route in local.billing_routes : route.dedicated])
  runtime_accessor_names = {
    for key, name in local.runtime_secret_names : key => name
    if !local.retire_shared_stripe || !contains(["stripe_secret_key", "stripe_webhook"], key)
  }
}

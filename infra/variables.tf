variable "project_id" {
  description = "The GCP project ID"
  type        = string
}

variable "region" {
  description = "Default region for resources"
  type        = string
  default     = "europe-west1"
}

variable "playwright_image" {
  description = "Container image used by the Playwright Cloud Run job"
  type        = string
  default     = "gcr.io/cloudrun/hello"
}

variable "playwright_network_name" {
  description = "VPC network name that Playwright resources attach to"
  type        = string
  default     = "default"
}

variable "playwright_proxy_subnetwork_name" {
  description = "Regional managed proxy subnetwork name used by Playwright resources"
  type        = string
  default     = ""
}

variable "playwright_subnetwork_name" {
  description = "Subnetwork name in the selected VPC for Playwright traffic"
  type        = string
  default     = "default"
}

variable "playwright_proxy_subnet_cidr" {
  description = "CIDR range for the Playwright managed proxy subnetwork; must not overlap existing custom subnets"
  type        = string
  default     = "10.10.0.0/23"
}

variable "gcs_proxy_image" {
  description = "Container image used by the internal Cloud Run GCS proxy"
  type        = string
  default     = ""

  validation {
    condition     = var.gcs_proxy_image != "" || !startswith(var.environment, "t-")
    error_message = "Set gcs_proxy_image when the environment enables Playwright (t- prefixed)."
  }
}

variable "static_site_bucket_name" {
  description = "Bucket name for the Dendrite static website"
  type        = string
  default     = "www.dendritestories.co.nz"
}

variable "test_static_site_bucket_name" {
  description = "Shared long-lived static website bucket for t-* test environments; when unset, a deterministic project/region name is used"
  type        = string
  default     = null
}

variable "cloud_functions_runtime" {
  description = "Runtime to use for all Cloud Functions"
  type        = string
  default     = "nodejs22"
}

variable "https_security_level" {
  description = "Security level for HTTPS triggered functions"
  type        = string
  default     = "SECURE_ALWAYS"
}

variable "environment" {
  description = "Deployment environment identifier, either prod or t-*"
  type        = string

  validation {
    condition     = var.environment == "prod" || startswith(var.environment, "t-")
    error_message = "environment must be prod or start with t-."
  }
}

variable "function_endpoint_registry_bucket_name" {
  description = "Optional stable GCS bucket name for the production function endpoint registry"
  type        = string
  default     = null

  validation {
    condition = var.function_endpoint_registry_bucket_name == null || (
      length(trimspace(var.function_endpoint_registry_bucket_name)) > 0
    )
    error_message = "function_endpoint_registry_bucket_name must be omitted or a non-empty bucket name."
  }
}

variable "github_run_id" {
  description = "GitHub Actions run identifier for tagging ephemeral resources"
  type        = string
  default     = ""
}

variable "enable_lb" {
  description = "Whether to provision the global HTTPS load balancer"
  type        = bool
  default     = true
}

variable "codex_vm_enabled" {
  description = "Whether to provision the production Codex administration VM"
  type        = bool
  default     = false
}

variable "codex_vm_zone" {
  description = "Compute Engine zone for the Codex administration VM"
  type        = string
  default     = "europe-west1-b"
}

variable "codex_vm_machine_type" {
  description = "Machine type for the Codex administration VM"
  type        = string
  default     = "e2-small"
}

variable "codex_vm_disk_size_gb" {
  description = "Boot disk size in GiB for the Codex administration VM"
  type        = number
  default     = 20

  validation {
    condition     = var.codex_vm_disk_size_gb >= 10
    error_message = "codex_vm_disk_size_gb must be at least 10 GiB."
  }
}

variable "codex_admin_member" {
  description = "IAM user or group permitted to administer the Codex VM"
  type        = string
  default     = ""

  validation {
    condition     = var.codex_admin_member == "" || can(regex("^(user|group):[^@\\s]+@[^@\\s]+$", var.codex_admin_member))
    error_message = "codex_admin_member must be empty or an IAM member beginning with user: or group:."
  }
}

variable "project_level_environment" {
  description = "Environment that manages project-level singleton resources"
  type        = string
  default     = "prod"
}

variable "database_id" {
  description = "Firestore database identifier to target (\"(default)\" or a named database)"
  type        = string
  default     = "(default)"
}

variable "billing_enabled" {
  description = "Whether new billing offers, checkouts, and operation charges are enabled"
  type        = bool
  default     = false
}

variable "dendrite_usage_charging_enabled" {
  description = "Enforce priced Dendrite usage funding. Enable only in isolated test deployments until authorized for production."
  type        = bool
  default     = false
}

variable "get_author_uuid_v2_billing_enabled" {
  description = "Whether get-author-uuid-v2 charges the configured operation price"
  type        = bool
  default     = false
}

variable "openai_chat_enabled" {
  description = "Whether the fixed-model, credit-billed OpenAI chat endpoint is enabled"
  type        = bool
  default     = false
}

variable "enable_runner_commitment_projection" {
  description = "Whether object-minute rental search reads from the backfilled runner commitment projection"
  type        = bool
  default     = false
}

variable "create_default_firestore_database" {
  description = "Whether Terraform should attempt to create the default Firestore database when managing project-level resources"
  type        = bool
  default     = true
}


variable "stripe_secret_key_version" {
  description = "Explicit Secret Manager version for the environment's Stripe API key"
  type        = number
  default     = 1
}

variable "stripe_webhook_secret_version" {
  description = "Explicit Secret Manager version for the environment's Stripe webhook secret"
  type        = number
  default     = 1
}

variable "openai_api_key_version" {
  description = "Explicit Secret Manager version for the environment's OpenAI API key"
  type        = number
  default     = 1
}

variable "production_alert_email" {
  description = "Email address for production-only GCP error alerts"
  type        = string
  default     = ""
  sensitive   = true
}

variable "public_billing_origin" {
  description = "Public origin used in Stripe Checkout success and cancel URLs"
  type        = string
  default     = "https://www.dendritestories.co.nz"
}

variable "google_oauth_client_id" {
  description = "OAuth client ID for Google sign-in"
  type        = string
}

variable "google_oauth_client_secret" {
  description = "OAuth client secret for Google sign-in"
  type        = string
}

variable "gis_one_tap_client_id" {
  description = "Optional GIS One-Tap client ID"
  type        = string
  default     = ""
}

variable "identity_platform_authorized_domains" {
  description = "Allowed domains for project-level Identity Platform configuration"
  type        = list(string)
  default = [
    "dendritestories.co.nz",
    "www.dendritestories.co.nz",
    "mattheard.net",
    "localhost",
  ]
}

variable "stripe_real_e2e" {
  description = "Run hosted Stripe Checkout in the temporary Playwright job"
  type        = bool
  default     = false
}

variable "gcp_release_commit" {
  description = "Git commit deployed by the GCP production workflow"
  type        = string
  default     = null
}

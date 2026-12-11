variable "dendrite_marketing_shadow_bucket" {
  description = "Private daily pricing bucket for the page-writing marketing shadow pilot. Empty disables the pilot."
  type        = string
  default     = ""
}

variable "dendrite_marketing_stripe_read_secret" {
  description = "Secret Manager ID for the restricted Stripe payment-method read key."
  type        = string
  default     = ""
}

resource "google_storage_bucket_iam_member" "dendrite_marketing_price_reader" {
  count  = local.dendrite_marketing_shadow_bucket == "" ? 0 : 1
  bucket = local.dendrite_marketing_shadow_bucket
  role   = "roles/storage.objectViewer"
  member = local.cloud_function_runtime_service_account_member
  condition {
    title      = "ReadPublishedPrices"
    expression = "resource.type == 'storage.googleapis.com/Object' && resource.name.startsWith('projects/_/buckets/${local.dendrite_marketing_shadow_bucket}/objects/${local.dendrite_marketing_price_prefix}')"
  }
}

resource "google_secret_manager_secret_iam_member" "dendrite_marketing_stripe_reader" {
  count     = local.dendrite_marketing_test || var.dendrite_marketing_stripe_read_secret == "" ? 0 : 1
  project   = var.project_id
  secret_id = var.dendrite_marketing_stripe_read_secret
  role      = "roles/secretmanager.secretAccessor"
  member    = local.cloud_function_runtime_service_account_member
}

locals {
  dendrite_marketing_test           = var.environment != "prod" && var.stripe_real_e2e
  dendrite_marketing_shadow_bucket  = local.dendrite_marketing_test ? local.test_static_site_bucket_name : var.dendrite_marketing_shadow_bucket
  dendrite_marketing_price_prefix   = local.dendrite_marketing_test ? "${var.environment}/marketing-prices/" : "prices/"
  dendrite_marketing_stripe_secret  = local.dendrite_marketing_test ? local.runtime_secret_names.stripe_secret_key : var.dendrite_marketing_stripe_read_secret
  dendrite_marketing_stripe_version = local.dendrite_marketing_test ? var.stripe_secret_key_version : "latest"
  dendrite_marketing_fixture_day    = formatdate("YYYY-MM-DD", plantimestamp())
}

resource "google_storage_bucket_object" "dendrite_marketing_test_quote" {
  count        = local.dendrite_marketing_test ? 1 : 0
  bucket       = local.dendrite_marketing_shadow_bucket
  name         = "${local.dendrite_marketing_price_prefix}${local.dendrite_marketing_fixture_day}.json"
  content_type = "application/json"
  content = jsonencode({
    schemaVersion = 1
    mode          = "shadow"
    currency      = "USD"
    valuationDate = local.dendrite_marketing_fixture_day
    inputSha256   = sha256("write-story-page fixture ${local.dendrite_marketing_fixture_day}")
    entries = [{
      operationId           = "write-story-page"
      candidatePriceCredits = 400
      totalDirectCostUsd    = "0.000100"
      observed              = { successfulIntents = 1 }
      }, {
      operationId           = "start-story"
      candidatePriceCredits = 400
      totalDirectCostUsd    = "0.000100"
      observed              = { successfulIntents = 1 }
      }, {
      operationId           = "report-story-variant"
      candidatePriceCredits = 400
      totalDirectCostUsd    = "0.000100"
      observed              = { successfulIntents = 1 }
      }, {
      operationId           = "request-moderation-assignment"
      candidatePriceCredits = 400
      totalDirectCostUsd    = "0.000100"
      observed              = { successfulIntents = 1 }
      }, {
      operationId           = "submit-moderation-rating"
      candidatePriceCredits = 400
      totalDirectCostUsd    = "0.000100"
      observed              = { successfulIntents = 1 }
      }, {
      operationId           = "open-moderation-review"
      candidatePriceCredits = 400
      totalDirectCostUsd    = "0.000100"
      observed              = { successfulIntents = 1 }
      }, {
      operationId           = "view-credit-packages"
      candidatePriceCredits = 400
      totalDirectCostUsd    = "0.000100"
      observed              = { successfulIntents = 1 }
      }, {
      operationId           = "check-credit-purchase"
      candidatePriceCredits = 2
      totalDirectCostUsd    = "0.000001"
      observed              = { successfulIntents = 1 }
      }, {
      operationId           = "access-author-profile"
      candidatePriceCredits = 2
      totalDirectCostUsd    = "0.000001"
      observed              = { successfulIntents = 1 }
    }]
  })
}

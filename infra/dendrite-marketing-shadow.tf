variable "dendrite_marketing_shadow_bucket" {
  description = "Private daily pricing bucket for the page-writing marketing shadow pilot. Empty disables the pilot."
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

locals {
  dendrite_marketing_test          = var.environment != "prod" && var.stripe_real_e2e
  dendrite_marketing_shadow_bucket = var.environment == "prod" ? google_storage_bucket.dendrite_shadow_price_history[0].name : (local.dendrite_marketing_test ? local.test_static_site_bucket_name : var.dendrite_marketing_shadow_bucket)
  dendrite_marketing_price_prefix  = local.dendrite_marketing_test ? "${var.environment}/marketing-prices/" : "prices/"
  dendrite_marketing_fixture_day   = formatdate("YYYY-MM-DD", plantimestamp())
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
      candidatePriceCredits = 14
      totalDirectCostUsd    = "0.000001"
      observed              = { successfulIntents = 1 }
      }, {
      operationId           = "access-author-profile"
      candidatePriceCredits = 46
      totalDirectCostUsd    = "0.000001"
      observed              = { successfulIntents = 1 }
    }]
  })
}

resource "google_secret_manager_secret" "marketing_read" {
  count     = var.environment == "prod" ? 1 : 0
  project   = var.project_id
  secret_id = "dadeto-prod-marketing-read"
  replication {
    auto {}
  }
}

resource "google_storage_bucket_iam_member" "billing_price_reader" {
  count  = var.environment == "prod" && local.billing_routes.refunds.dedicated ? 1 : 0
  bucket = local.dendrite_marketing_shadow_bucket
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${local.billing_reads_email}"
  condition {
    title      = "ReadPublishedBillingPrices"
    expression = "resource.type == 'storage.googleapis.com/Object' && resource.name.startsWith('projects/_/buckets/${local.dendrite_marketing_shadow_bucket}/objects/prices/')"
  }
}

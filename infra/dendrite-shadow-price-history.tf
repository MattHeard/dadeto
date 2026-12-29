locals {
  dendrite_billing_dataset = "billing_export"
  dendrite_billing_table   = "gcp_billing_export_resource_v1_017FD1_2B8850_1417B7"
}

resource "google_project_iam_member" "dendrite_price_capture" {
  for_each = var.environment == "prod" ? toset([
    "roles/bigquery.jobUser",
    "roles/logging.viewer",
  ]) : toset([])

  project = var.project_id
  role    = each.value
  member  = google_service_account.dendrite_shadow_price_publisher[0].member
}

# The billing administrator grants the publisher Data Viewer on the export table.
removed {
  from = google_bigquery_table_iam_member.dendrite_price_billing_viewer

  lifecycle {
    destroy = false
  }
}

resource "google_storage_bucket" "dendrite_shadow_price_history" {
  count = var.environment == "prod" ? 1 : 0

  name                        = "${var.project_id}-dendrite-shadow-prices"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  lifecycle {
    prevent_destroy = true
  }
}

resource "google_service_account" "dendrite_shadow_price_publisher" {
  count = var.environment == "prod" ? 1 : 0

  account_id   = "dendrite-shadow-prices"
  display_name = "Dendrite shadow price publisher"
}

resource "google_storage_bucket_iam_member" "dendrite_shadow_price_publisher" {
  for_each = var.environment == "prod" ? toset([
    "roles/storage.objectCreator",
    "roles/storage.objectViewer",
  ]) : toset([])

  bucket = google_storage_bucket.dendrite_shadow_price_history[0].name
  role   = each.value
  member = google_service_account.dendrite_shadow_price_publisher[0].member
}

data "archive_file" "dendrite_shadow_price_publisher" {
  count       = var.environment == "prod" ? 1 : 0
  type        = "zip"
  output_path = "${path.module}/build/dendrite-shadow-prices.zip"

  dynamic "source" {
    for_each = {
      "package.json"                                                           = "src/cloud/dendrite-shadow-prices/package.json"
      "src/cloud/dendrite-shadow-prices/index.js"                              = "src/cloud/dendrite-shadow-prices/index.js"
      "src/core/cloud/dendrite-shadow-prices/publish.js"                       = "src/core/cloud/dendrite-shadow-prices/publish.js"
      "src/core/cloud/dendrite-shadow-prices/cdn-price-input.js"               = "src/core/cloud/dendrite-shadow-prices/cdn-price-input.js"
      "src/core/cloud/dendrite-shadow-prices/dendrite-price-reconciliation.js" = "src/core/cloud/dendrite-shadow-prices/dendrite-price-reconciliation.js"
      "src/core/cloud/dendrite-shadow-prices/dendrite-price-snapshot.js"       = "src/core/cloud/dendrite-shadow-prices/dendrite-price-snapshot.js"
      "src/core/browser/cost-registry-core.js"                                 = "src/core/browser/cost-registry-core.js"
      "src/logic/core/cloud/billing/dendrite-charge-policy.js"                 = "src/logic/core/cloud/billing/dendrite-charge-policy.js"
      "src/core/cloud/billing/marketing-quote-core.js"                         = "src/core/cloud/billing/marketing-quote-core.js"
      "src/core/cloud/dendrite-shadow-prices/collect-evidence.js"              = "src/core/cloud/dendrite-shadow-prices/collect-evidence.js"
      "src/core/cloud/dendrite-shadow-prices/writing-observations.js"          = "src/core/cloud/dendrite-shadow-prices/writing-observations.js"
      "src/cloud/dendrite-shadow-prices/billing-usage.sql"                     = "src/cloud/dendrite-shadow-prices/billing-usage.sql"
      "src/cloud/dendrite-shadow-prices/evidence-client.js"                    = "src/cloud/dendrite-shadow-prices/evidence-client.js"
      "src/core/cloud/dendrite-shadow-prices/reader-observations.js"           = "src/core/cloud/dendrite-shadow-prices/reader-observations.js"
      "src/logic/boundary/cloud/observation-window.js"                         = "src/logic/boundary/cloud/observation-window.js"
      "src/logic/core/cloud/observation-time.js"                               = "src/logic/core/cloud/observation-time.js"
      "docs/dendrite-intent-cost-rates.json"                                   = "docs/dendrite-intent-cost-rates.json"
      "docs/billing-intent-catalog.json"                                       = "docs/billing-intent-catalog.json"
    }
    content {
      filename = source.key
      content  = file("${path.module}/../${source.value}")
    }
  }
}

resource "google_storage_bucket_object" "dendrite_shadow_price_source" {
  count  = var.environment == "prod" ? 1 : 0
  name   = "prod-dendrite-shadow-prices-${data.archive_file.dendrite_shadow_price_publisher[0].output_sha256}.zip"
  bucket = google_storage_bucket.gcf_source_bucket.name
  source = data.archive_file.dendrite_shadow_price_publisher[0].output_path
}

resource "google_service_account" "dendrite_price_scheduler" {
  count        = var.environment == "prod" ? 1 : 0
  account_id   = "dendrite-price-scheduler"
  display_name = "Dendrite shadow price scheduler"
}

resource "google_service_account_iam_member" "terraform_can_use_dendrite_price_accounts" {
  for_each = var.environment == "prod" ? toset(["publisher", "scheduler"]) : toset([])

  service_account_id = each.key == "publisher" ? google_service_account.dendrite_shadow_price_publisher[0].name : google_service_account.dendrite_price_scheduler[0].name
  role               = "roles/iam.serviceAccountUser"
  member             = local.terraform_service_account_member
}

resource "google_cloudfunctions_function" "dendrite_shadow_price_publisher" {
  count                        = var.environment == "prod" ? 1 : 0
  name                         = "prod-dendrite-shadow-prices"
  region                       = var.region
  runtime                      = var.cloud_functions_runtime
  entry_point                  = "handle"
  source_archive_bucket        = google_storage_bucket.gcf_source_bucket.name
  source_archive_object        = google_storage_bucket_object.dendrite_shadow_price_source[0].name
  trigger_http                 = true
  https_trigger_security_level = var.https_security_level
  service_account_email        = google_service_account.dendrite_shadow_price_publisher[0].email

  environment_variables = {
    DENDRITE_PRICE_PROJECT        = var.project_id
    DENDRITE_PRICE_BILLING_TABLE  = "${var.project_id}.${local.dendrite_billing_dataset}.${local.dendrite_billing_table}"
    DENDRITE_PRICE_SOURCE_COMMIT  = var.gcp_release_commit
    DENDRITE_PRICE_HISTORY_BUCKET = google_storage_bucket.dendrite_shadow_price_history[0].name
  }

  depends_on = [
    google_project_service.project_level,
    google_project_iam_member.terraform_service_account_roles["cloudfunctions_access"],
    google_service_account_iam_member.terraform_can_use_dendrite_price_accounts,
  ]
}

resource "google_cloudfunctions_function_iam_member" "dendrite_price_scheduler_invoker" {
  count          = var.environment == "prod" ? 1 : 0
  project        = var.project_id
  region         = var.region
  cloud_function = google_cloudfunctions_function.dendrite_shadow_price_publisher[0].name
  role           = local.cloud_functions_invoker_role
  member         = google_service_account.dendrite_price_scheduler[0].member
}

resource "google_cloud_scheduler_job" "dendrite_shadow_prices_daily" {
  count     = var.environment == "prod" ? 1 : 0
  name      = "prod-dendrite-shadow-prices-daily"
  schedule  = "17 23 * * *"
  time_zone = "UTC"

  retry_config {
    retry_count        = 3
    max_retry_duration = "1200s"
  }

  http_target {
    http_method = "POST"
    uri         = google_cloudfunctions_function.dendrite_shadow_price_publisher[0].https_trigger_url
    oidc_token {
      service_account_email = google_service_account.dendrite_price_scheduler[0].email
      audience              = google_cloudfunctions_function.dendrite_shadow_price_publisher[0].https_trigger_url
    }
  }

  depends_on = [
    google_cloudfunctions_function_iam_member.dendrite_price_scheduler_invoker,
    google_project_iam_member.terraform_service_account_roles["terraform_cloudscheduler_admin"],
    google_storage_bucket_iam_member.dendrite_shadow_price_publisher,
    google_project_iam_member.dendrite_price_capture,
  ]
}

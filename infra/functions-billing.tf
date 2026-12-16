data "archive_file" "billing_src" {
  type        = "zip"
  source_dir  = "${path.module}/cloud-functions/billing"
  output_path = "${path.module}/build/billing.zip"
}

resource "google_storage_bucket_object" "billing_zip" {
  name   = "${var.environment}-billing-${data.archive_file.billing_src.output_sha256}.zip"
  bucket = google_storage_bucket.gcf_source_bucket.name
  source = data.archive_file.billing_src.output_path
}

resource "google_cloudfunctions2_function" "billing" {
  name     = "${var.environment}-billing-packages"
  location = var.region

  build_config {
    runtime     = "nodejs22"
    entry_point = local.split_refunds ? "offers" : "handle"
    source {
      storage_source {
        bucket = google_storage_bucket.gcf_source_bucket.name
        object = google_storage_bucket_object.billing_zip.name
      }
    }
  }

  service_config {
    available_memory      = "256M"
    timeout_seconds       = 10
    max_instance_count    = 20
    service_account_email = local.billing_reads_email
    environment_variables = merge(local.cloud_function_environment, var.dendrite_usage_charging_enabled || var.environment == "prod" ? {
      DENDRITE_BILLING_READS_ENABLED   = tostring(var.dendrite_usage_charging_enabled)
      DENDRITE_MARKETING_SHADOW_BUCKET = local.dendrite_marketing_shadow_bucket
      DENDRITE_MARKETING_PRICE_PREFIX  = local.dendrite_marketing_price_prefix
    } : {})
    dynamic "secret_environment_variables" {
      for_each = var.dendrite_usage_charging_enabled && local.dendrite_marketing_stripe_secret != "" ? [local.dendrite_marketing_stripe_secret] : []
      content {
        key        = "STRIPE_MARKETING_READ_KEY"
        project_id = var.project_id
        secret     = secret_environment_variables.value
        version    = local.dendrite_marketing_stripe_version
      }
    }
    dynamic "secret_environment_variables" {
      for_each = local.split_refunds ? [] : [local.runtime_secret_names.stripe_secret_key]
      content {
        key        = "STRIPE_SECRET_KEY"
        project_id = var.project_id
        secret     = secret_environment_variables.value
        version    = var.stripe_secret_key_version
      }
    }
  }

  depends_on = [
    google_storage_bucket_iam_member.billing_price_reader,
    google_secret_manager_secret_iam_member.billing_marketing_reader,
    google_service_account_iam_member.billing_deployer,
    google_project_iam_member.billing_firestore,
    google_secret_manager_secret_iam_member.runtime_accessor,
    google_secret_manager_secret_version.test_runtime,
    google_project_service.project_level,
    google_project_iam_member.terraform_service_account_roles["cloudfunctions_access"],
    google_service_account_iam_member.terraform_can_impersonate_runtime,
  ]
}

resource "google_cloud_run_service_iam_member" "billing_public" {
  location   = google_cloudfunctions2_function.billing.location
  service    = google_cloudfunctions2_function.billing.name
  role       = "roles/run.invoker"
  member     = local.all_users_member
  depends_on = [google_cloudfunctions2_function.billing]
}

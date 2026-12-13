data "archive_file" "payment_webhook_src" {
  type        = "zip"
  source_dir  = "${path.module}/cloud-functions/payment-webhook"
  output_path = "${path.module}/build/payment-webhook.zip"
}

resource "google_storage_bucket_object" "payment_webhook_zip" {
  name   = "${var.environment}-payment-webhook-${data.archive_file.payment_webhook_src.output_sha256}.zip"
  bucket = google_storage_bucket.gcf_source_bucket.name
  source = data.archive_file.payment_webhook_src.output_path
}

resource "google_cloudfunctions2_function" "payment_webhook" {
  name     = "${var.environment}-payment-webhook"
  location = var.region

  build_config {
    runtime     = "nodejs22"
    entry_point = "handle"
    source {
      storage_source {
        bucket = google_storage_bucket.gcf_source_bucket.name
        object = google_storage_bucket_object.payment_webhook_zip.name
      }
    }
  }

  service_config {
    available_memory      = "256M"
    timeout_seconds       = 30
    max_instance_count    = 20
    service_account_email = local.billing_emails.webhook
    environment_variables = local.cloud_function_environment
    secret_environment_variables {
      key        = "STRIPE_WEBHOOK_SECRET"
      project_id = var.project_id
      secret     = local.billing_routes.webhook.secret
      version    = local.billing_routes.webhook.version
    }
  }

  depends_on = [
    google_service_account_iam_member.billing_deployer,
    google_project_iam_member.billing_firestore,
    google_secret_manager_secret_iam_member.runtime_accessor,
    google_secret_manager_secret_version.test_runtime,
    google_project_service.project_level,
    google_project_iam_member.terraform_service_account_roles["cloudfunctions_access"],
    google_service_account_iam_member.terraform_can_impersonate_runtime,
    google_service_account_iam_member.terraform_can_impersonate_default_compute,
  ]
}

resource "google_cloud_run_service_iam_member" "payment_webhook_public" {
  location = google_cloudfunctions2_function.payment_webhook.location
  service  = google_cloudfunctions2_function.payment_webhook.name
  role     = "roles/run.invoker"
  member   = local.all_users_member

  depends_on = [
    google_cloudfunctions2_function.payment_webhook,
    google_project_iam_member.terraform_service_account_roles["terraform_cloudfunctions_viewer"],
  ]
}

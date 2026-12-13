# Separate private entry point. The public billing function exposes only handle.
resource "google_cloudfunctions2_function" "billing_audit" {
  count    = var.environment == "prod" ? 1 : 0
  name     = "prod-billing-audit"
  location = var.region
  build_config {
    runtime     = "nodejs22"
    entry_point = "audit"
    source {
      storage_source {
        bucket = google_storage_bucket.gcf_source_bucket.name
        object = google_storage_bucket_object.billing_zip.name
      }
    }
  }
  service_config {
    available_memory      = "512M"
    timeout_seconds       = 240
    max_instance_count    = 1
    service_account_email = local.billing_emails.audit
    environment_variables = local.cloud_function_environment
    secret_environment_variables {
      key        = "STRIPE_SECRET_KEY"
      project_id = var.project_id
      secret     = local.billing_routes.audit.secret
      version    = local.billing_routes.audit.version
    }
  }
  depends_on = [
    google_service_account_iam_member.billing_deployer,
    google_project_iam_member.billing_firestore,
    google_secret_manager_secret_iam_member.runtime_accessor,
  ]
}

resource "google_cloud_run_service_iam_member" "billing_audit_invoker" {
  count    = var.environment == "prod" ? 1 : 0
  location = var.region
  service  = google_cloudfunctions2_function.billing_audit[0].name
  role     = "roles/run.invoker"
  member   = google_service_account.dendrite_price_scheduler[0].member
}

resource "google_cloud_scheduler_job" "billing_audit" {
  count            = var.environment == "prod" ? 1 : 0
  name             = "prod-billing-audit"
  schedule         = "*/15 * * * *"
  time_zone        = "UTC"
  attempt_deadline = "270s"
  http_target {
    http_method = "POST"
    uri         = google_cloudfunctions2_function.billing_audit[0].service_config[0].uri
    oidc_token {
      service_account_email = google_service_account.dendrite_price_scheduler[0].email
      audience              = google_cloudfunctions2_function.billing_audit[0].service_config[0].uri
    }
  }
  depends_on = [google_cloud_run_service_iam_member.billing_audit_invoker]
}

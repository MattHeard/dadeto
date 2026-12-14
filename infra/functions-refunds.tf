resource "google_cloudfunctions2_function" "billing_refunds" {
  count    = local.split_refunds ? 1 : 0
  name     = "${var.environment}-billing-refunds"
  location = var.region

  build_config {
    runtime     = "nodejs22"
    entry_point = "refunds"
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
    service_account_email = local.billing_emails.refunds
    environment_variables = local.cloud_function_environment
    secret_environment_variables {
      key        = "STRIPE_SECRET_KEY"
      project_id = var.project_id
      secret     = local.billing_routes.refunds.secret
      version    = local.billing_routes.refunds.version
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
  ]
}

resource "google_cloud_run_service_iam_member" "billing_refunds_public" {
  count    = local.split_refunds ? 1 : 0
  location = google_cloudfunctions2_function.billing_refunds[0].location
  service  = google_cloudfunctions2_function.billing_refunds[0].name
  role     = "roles/run.invoker"
  member   = local.all_users_member
}

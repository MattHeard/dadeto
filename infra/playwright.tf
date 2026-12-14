locals {
  playwright_job_name = "pw-e2e-${var.environment}"
  reports_bucket_name = "${var.project_id}-${var.region}-e2e-reports"
  report_prefix       = trimspace(var.github_run_id) != "" ? "${var.environment}/${var.github_run_id}" : var.environment
  gcs_proxy_name      = "${var.environment}-gcs-proxy"
  gcs_proxy_uri       = local.playwright_enabled ? format("http://%s", google_compute_address.gcs_proxy_ilb_ip[0].address) : null
}

data "google_compute_network" "playwright" {
  count = local.playwright_enabled ? 1 : 0

  name    = var.playwright_network_name
  project = var.project_id
}

data "google_compute_subnetwork" "playwright" {
  count = local.playwright_enabled ? 1 : 0

  name    = var.playwright_subnetwork_name
  region  = var.region
  project = var.project_id
}

data "google_compute_subnetwork" "playwright_proxy_only" {
  count = local.playwright_enabled ? 1 : 0

  name    = var.playwright_proxy_subnetwork_name
  region  = var.region
  project = var.project_id
}

resource "google_service_account" "playwright" {
  count = local.playwright_enabled ? 1 : 0

  account_id   = local.playwright_job_name
  display_name = "Playwright E2E runner (${var.environment})"
}

resource "google_project_service" "playwright_iamcredentials" {
  count = local.playwright_enabled ? 1 : 0

  project            = var.project_id
  service            = "iamcredentials.googleapis.com"
  disable_on_destroy = false
}

resource "google_service_account_iam_member" "tf_can_actas_playwright" {
  count = local.playwright_enabled ? 1 : 0

  service_account_id = google_service_account.playwright[0].name
  role               = "roles/iam.serviceAccountUser"
  member             = local.terraform_service_account_member
}

# The disposable Playwright identity can sign short-lived Firebase tenant
# custom tokens as itself, without granting it project-level IAM roles.
resource "google_service_account_iam_member" "playwright_can_sign_test_tokens" {
  count = local.playwright_enabled ? 1 : 0

  service_account_id = google_service_account.playwright[0].name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${google_service_account.playwright[0].email}"

  depends_on = [google_project_service.playwright_iamcredentials]
}

resource "google_project_iam_member" "pw_artifact_pull" {
  count = local.playwright_enabled ? 1 : 0

  project = var.project_id
  role    = "roles/artifactregistry.reader"
  member  = "serviceAccount:${google_service_account.playwright[0].email}"
}

resource "google_secret_manager_secret_iam_member" "playwright_webhook_accessor" {
  count = local.playwright_enabled ? 1 : 0

  project   = var.project_id
  secret_id = local.test_runtime_secret_names.stripe_webhook
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.playwright[0].email}"

  depends_on = [google_secret_manager_secret.runtime]
}

resource "google_project_iam_member" "tf_run_admin" {
  count = local.playwright_enabled ? 1 : 0

  project = var.project_id
  role    = "roles/run.admin"
  member  = local.terraform_service_account_member
}

resource "google_cloud_run_v2_service" "gcs_proxy" {
  count = local.playwright_enabled ? 1 : 0

  name                = local.gcs_proxy_name
  location            = var.region
  deletion_protection = false

  template {
    service_account = local.cloud_function_runtime_service_account_email

    containers {
      image = var.gcs_proxy_image

      env {
        name  = "BUCKET"
        value = local.dendrite_static_bucket_name
      }

      env {
        name  = "OBJECT_PREFIX"
        value = local.static_object_prefix
      }
    }

    vpc_access {
      network_interfaces {
        network    = data.google_compute_network.playwright[0].id
        subnetwork = data.google_compute_subnetwork.playwright[0].id
      }
    }
  }

  traffic {
    type    = "TRAFFIC_TARGET_ALLOCATION_TYPE_LATEST"
    percent = 100
  }

  ingress = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  depends_on = [
    google_project_iam_member.terraform_service_account_network_roles["terraform_security_admin"],
    google_project_iam_member.terraform_service_account_network_roles["terraform_network_admin"],
    data.google_compute_subnetwork.playwright_proxy_only,
  ]
}

resource "google_cloud_run_v2_service_iam_member" "gcs_proxy_unauth" {
  count = local.playwright_enabled ? 1 : 0

  location = var.region
  name     = google_cloud_run_v2_service.gcs_proxy[0].name
  role     = "roles/run.invoker"
  member   = local.all_users_member
}

resource "google_compute_region_network_endpoint_group" "gcs_proxy_neg" {
  count = local.playwright_enabled ? 1 : 0

  name                  = "${var.environment}-gcs-proxy-neg"
  region                = var.region
  network_endpoint_type = "SERVERLESS"

  cloud_run {
    service = google_cloud_run_v2_service.gcs_proxy[0].name
  }
}

resource "google_compute_region_backend_service" "gcs_proxy_be" {
  count = local.playwright_enabled ? 1 : 0

  name                  = "${var.environment}-gcs-proxy-be"
  region                = var.region
  load_balancing_scheme = "INTERNAL_MANAGED"
  protocol              = "HTTP"

  backend {
    group = google_compute_region_network_endpoint_group.gcs_proxy_neg[0].id
  }
}

resource "google_compute_region_url_map" "gcs_proxy_map" {
  count = local.playwright_enabled ? 1 : 0

  name            = "${var.environment}-gcs-proxy-map"
  region          = var.region
  default_service = google_compute_region_backend_service.gcs_proxy_be[0].id
}

resource "google_compute_region_target_http_proxy" "gcs_proxy_proxy" {
  count = local.playwright_enabled ? 1 : 0

  name    = "${var.environment}-gcs-proxy-proxy"
  region  = var.region
  url_map = google_compute_region_url_map.gcs_proxy_map[0].id
}

resource "google_compute_address" "gcs_proxy_ilb_ip" {
  count = local.playwright_enabled ? 1 : 0

  name         = "${var.environment}-gcs-proxy-ilb"
  region       = var.region
  address_type = "INTERNAL"
  purpose      = "GCE_ENDPOINT"
  subnetwork   = data.google_compute_subnetwork.playwright[0].id

  depends_on = [
    google_project_iam_member.terraform_service_account_network_roles["terraform_security_admin"],
    google_project_iam_member.terraform_service_account_network_roles["terraform_network_admin"],
    data.google_compute_subnetwork.playwright_proxy_only,
  ]
}

resource "google_compute_forwarding_rule" "gcs_proxy_ilb_fw" {
  count = local.playwright_enabled ? 1 : 0

  name                  = "${var.environment}-gcs-proxy-ilb-fw"
  region                = var.region
  load_balancing_scheme = "INTERNAL_MANAGED"
  ip_protocol           = "TCP"
  port_range            = "80"
  target                = google_compute_region_target_http_proxy.gcs_proxy_proxy[0].id
  network               = data.google_compute_network.playwright[0].id
  subnetwork            = data.google_compute_subnetwork.playwright[0].id
  ip_address            = google_compute_address.gcs_proxy_ilb_ip[0].address

  depends_on = [
    google_project_iam_member.terraform_service_account_network_roles["terraform_security_admin"],
    google_project_iam_member.terraform_service_account_network_roles["terraform_network_admin"],
    data.google_compute_subnetwork.playwright_proxy_only,
  ]
}

resource "google_storage_bucket" "e2e_reports" {
  count = local.manage_project_level_resources ? 1 : 0

  name                        = local.reports_bucket_name
  location                    = var.region
  uniform_bucket_level_access = true

  lifecycle {
    prevent_destroy = true
  }

  versioning {
    enabled = false
  }

  lifecycle_rule {
    action {
      type = "Delete"
    }

    condition {
      age = 7
    }
  }
}

resource "google_storage_bucket_iam_member" "reports_writer" {
  count = local.playwright_enabled ? 1 : 0

  bucket = local.reports_bucket_name
  role   = "roles/storage.objectCreator"
  member = "serviceAccount:${google_service_account.playwright[0].email}"

  depends_on = [google_storage_bucket.e2e_reports]
}

resource "google_cloud_run_v2_job" "playwright" {
  count = local.playwright_enabled ? 1 : 0

  name                = local.playwright_job_name
  location            = var.region
  deletion_protection = false

  template {
    task_count  = 1
    parallelism = 1

    template {
      service_account = google_service_account.playwright[0].email

      containers {
        image = var.playwright_image

        env {
          name  = "BASE_URL"
          value = local.gcs_proxy_uri
        }

        env {
          name  = "PLAYWRIGHT_BASE_URL"
          value = local.gcs_proxy_uri
        }

        env {
          name  = "API_BASE_URL"
          value = google_cloudfunctions2_function.get_api_key_credit_v2.service_config[0].uri
        }

        env {
          name  = "STRIPE_REAL_E2E"
          value = tostring(var.stripe_real_e2e)
        }

        env {
          name  = "DENDRITE_PAGE_SUBMISSION_URL"
          value = google_cloudfunctions_function.submit_new_page.https_trigger_url
        }

        env {
          name  = "DADETO_CHECKOUT_URL"
          value = google_cloudfunctions2_function.checkout_session.service_config[0].uri
        }

        env {
          name  = "DADETO_PURCHASE_STATUS_URL"
          value = google_cloudfunctions2_function.billing_purchase_status.service_config[0].uri
        }

        env {
          name  = "DADETO_BILLING_URL"
          value = google_cloudfunctions2_function.billing.service_config[0].uri
        }
        env {
          name  = "DADETO_REFUNDS_URL"
          value = google_cloudfunctions2_function.billing_refunds[0].service_config[0].uri
        }

        env {
          name  = "PAYMENT_WEBHOOK_URL"
          value = google_cloudfunctions2_function.payment_webhook.service_config[0].uri
        }

        env {
          name = "STRIPE_WEBHOOK_SECRET"

          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.runtime["stripe_webhook"].id
              version = var.stripe_webhook_secret_version
            }
          }
        }

        env {
          name  = "OBJECT_MINUTE_RENTAL_SEARCH_URL"
          value = google_cloudfunctions2_function.object_minute_rental_search.service_config[0].uri
        }

        env {
          name  = "GET_AUTHOR_UUID_V2_URL"
          value = google_cloudfunctions2_function.get_author_uuid_v2.service_config[0].uri
        }

        env {
          name  = "GET_AUTHOR_UUID_V2_TENANT_ID"
          value = google_identity_platform_tenant.environment.name
        }

        env {
          name  = "GET_AUTHOR_UUID_V2_TEST_SIGNER_SERVICE_ACCOUNT"
          value = google_service_account.playwright[0].email
        }

        env {
          name  = "FIREBASE_PROJECT_ID"
          value = var.project_id
        }

        env {
          name  = "FIREBASE_API_KEY"
          value = data.google_firebase_web_app_config.frontend.api_key
        }

        env {
          name  = "REPORT_BUCKET"
          value = local.reports_bucket_name
        }

        env {
          name  = "REPORT_PREFIX"
          value = local.report_prefix
        }

        env {
          name  = "PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD"
          value = "1"
        }

        env {
          name  = "PLAYWRIGHT_BROWSERS_PATH"
          value = "/ms-playwright"
        }

        env {
          name  = "NPM_CONFIG_FUND"
          value = "false"
        }

        env {
          name  = "NPM_CONFIG_AUDIT"
          value = "false"
        }

        env {
          name  = "NPM_CONFIG_PROGRESS"
          value = "false"
        }

        resources {
          limits = {
            cpu    = "2000m"
            memory = "2Gi"
          }
        }
      }

      vpc_access {
        network_interfaces {
          network    = data.google_compute_network.playwright[0].id
          subnetwork = data.google_compute_subnetwork.playwright[0].id
        }

        egress = "PRIVATE_RANGES_ONLY"
      }

      timeout     = "600s"
      max_retries = 0
    }
  }

  depends_on = [
    google_service_account_iam_member.tf_can_actas_playwright,
    google_service_account_iam_member.playwright_can_sign_test_tokens,
    google_project_iam_member.tf_run_admin,
    google_storage_bucket_iam_member.reports_writer,
    google_secret_manager_secret_iam_member.playwright_webhook_accessor,
    google_secret_manager_secret_version.test_runtime,
  ]
}

output "reports_bucket" {
  value = local.playwright_enabled ? local.reports_bucket_name : null
}

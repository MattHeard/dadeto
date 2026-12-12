resource "google_cloud_run_v2_job" "stripe_live_readiness" {
  count               = var.environment == "prod" ? 1 : 0
  name                = "prod-stripe-live-readiness"
  location            = var.region
  deletion_protection = false

  template {
    template {
      service_account = local.cloud_function_runtime_service_account_email
      timeout         = "30s"
      max_retries     = 0

      containers {
        image   = "docker.io/library/node@sha256:8e12e31d005d7c14673383bdc64449a483168ec397230792c493fce5c28013e8" # 24-bookworm-slim, linux/amd64
        command = ["node"]
        args    = ["--input-type=module", "--eval", file("${path.module}/../scripts/gcp-stripe-live-readiness.js")]

        env {
          name  = "EXPECTED_WEBHOOK_URL"
          value = google_cloudfunctions2_function.payment_webhook.service_config[0].uri
        }
        env {
          name = "STRIPE_SECRET_KEY"
          value_source {
            secret_key_ref {
              secret  = local.runtime_secret_names.stripe_secret_key
              version = tostring(var.stripe_secret_key_version)
            }
          }
        }
      }
    }
  }

  depends_on = [google_secret_manager_secret_iam_member.runtime_accessor]
}

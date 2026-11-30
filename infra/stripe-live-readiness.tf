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
        image   = "docker.io/library/node@sha256:e0e989b967dacc279681ed81774b2ce9eeebbb0efb8e0c427573235bebf1eda1" # 24-bookworm-slim, linux/amd64
        command = ["node"]
        args    = ["--input-type=module", "--eval", file("${path.module}/../scripts/gcp-stripe-live-readiness.js")]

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

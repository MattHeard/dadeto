locals {
  production_alerting_enabled = var.environment == "prod" && trimspace(var.production_alert_email) != ""
}

# Keep policy editing available while replacing the broad project grant.
moved {
  from = google_project_iam_member.terraform_service_account_roles["monitoring_editor"]
  to   = google_project_iam_member.terraform_alert_policy_editor[0]
}

resource "google_project_iam_member" "terraform_alert_policy_editor" {
  count   = local.manage_project_level_resources ? 1 : 0
  project = var.project_id
  role    = "roles/monitoring.alertPolicyEditor"
  member  = local.terraform_service_account_member

  lifecycle {
    create_before_destroy = true
  }
}

resource "google_project_service" "monitoring" {
  count              = local.manage_project_level_resources && local.production_alerting_enabled ? 1 : 0
  project            = var.project_id
  service            = "monitoring.googleapis.com"
  disable_on_destroy = false

  lifecycle {
    prevent_destroy = true
  }
}

resource "google_monitoring_notification_channel" "production_email" {
  count        = local.production_alerting_enabled ? 1 : 0
  project      = var.project_id
  display_name = "Production error email"
  type         = "email"

  labels = {
    email_address = trimspace(var.production_alert_email)
  }

  depends_on = [
    google_project_service.monitoring,
    google_project_iam_member.terraform_service_account_roles["monitoring_channel_editor"],
  ]
}

resource "google_monitoring_alert_policy" "production_errors" {
  count        = local.production_alerting_enabled ? 1 : 0
  project      = var.project_id
  display_name = "Production Cloud Function errors"
  combiner     = "OR"
  enabled      = true

  conditions {
    display_name = "Prod error logs"

    condition_matched_log {
      filter = <<-EOT
(
  resource.type="cloud_function" OR
  resource.type="cloud_run_revision"
)
(
  resource.labels.function_name=~"^prod-" OR
  resource.labels.service_name=~"^prod-"
)
severity>=ERROR
EOT
    }
  }

  alert_strategy {
    notification_rate_limit {
      period = "300s"
    }
  }

  notification_channels = [
    google_monitoring_notification_channel.production_email[0].name,
  ]

  depends_on = [
    google_project_service.monitoring,
    google_project_iam_member.terraform_alert_policy_editor,
  ]
}

# A scheduler outage produces no function error. Combine revisions so a
# normal deployment does not page the operator for retiring an old revision.
resource "google_monitoring_alert_policy" "billing_audit_missing" {
  count        = local.production_alerting_enabled ? 1 : 0
  project      = var.project_id
  display_name = "Production billing audit missing for 45 minutes"
  combiner     = "OR"
  enabled      = true

  conditions {
    display_name = "No successful billing audit request"
    condition_absent {
      filter   = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${google_cloudfunctions2_function.billing_audit[0].name}\" AND resource.labels.location=\"${var.region}\" AND metric.type=\"run.googleapis.com/request_count\" AND metric.labels.response_code_class=\"2xx\""
      duration = "2700s"
      aggregations {
        alignment_period     = "60s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content   = "Keep purchases disabled. Check billing-controls/audit checkedAt, prod-billing-audit Scheduler history, invocation permissions and function logs. Follow docs/billing-hardening-runbook.md before restoring purchases."
  }

  notification_channels = [google_monitoring_notification_channel.production_email[0].name]

  depends_on = [google_project_iam_member.terraform_alert_policy_editor]
}

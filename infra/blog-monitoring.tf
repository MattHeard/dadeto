variable "blog_billing_account" {
  type    = string
  default = ""
}

resource "google_billing_budget" "blog" {
  count           = local.blog_enabled && var.blog_billing_account != "" ? 1 : 0
  billing_account = var.blog_billing_account
  display_name    = "Hosting project monthly spend"
  budget_filter {
    projects = ["projects/${data.google_project.project.number}"]
  }
  amount {
    specified_amount { units = "50" }
  }
  dynamic "threshold_rules" {
    for_each = [0.5, 0.9, 1]
    content { threshold_percent = threshold_rules.value }
  }
}

resource "google_monitoring_uptime_check_config" "blog" {
  count        = local.blog_edge ? 1 : 0
  display_name = "Blog staging HTTPS"
  timeout      = "10s"
  period       = "60s"
  http_check {
    path         = "/"
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }
  monitored_resource {
    type   = "uptime_url"
    labels = { project_id = var.project_id, host = local.blog_sites.staging }
  }
  lifecycle {
    precondition {
      condition     = local.production_alerting_enabled && var.blog_billing_account != ""
      error_message = "Configure production alert email and billing account before edge activation."
    }
  }
}

resource "google_monitoring_alert_policy" "blog" {
  count                 = local.blog_edge && local.production_alerting_enabled ? 1 : 0
  display_name          = "Blog staging unreachable or mirror errors"
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.production_email[0].name]
  conditions {
    display_name = "Staging unavailable for five minutes"
    condition_threshold {
      filter          = "resource.type=\"uptime_url\" AND metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND metric.labels.check_id=\"${google_monitoring_uptime_check_config.blog[0].uptime_check_id}\""
      comparison      = "COMPARISON_LT"
      threshold_value = 1
      duration        = "300s"
      aggregations {
        alignment_period   = "60s"
        per_series_aligner = "ALIGN_FRACTION_TRUE"
      }
    }
  }
  conditions {
    display_name = "Blog backend 5xx responses"
    condition_threshold {
      filter          = "resource.type=\"https_lb_rule\" AND resource.labels.backend_target_name=monitoring.regex.full_match(\"blog-(production|staging)\") AND metric.type=\"loadbalancing.googleapis.com/https/request_count\" AND metric.labels.response_code_class=\"500\""
      comparison      = "COMPARISON_GT"
      threshold_value = 0
      duration        = "0s"
      aggregations {
        alignment_period   = "300s"
        per_series_aligner = "ALIGN_SUM"
      }
    }
  }
}

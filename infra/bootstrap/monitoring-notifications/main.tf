# Applied by a project administrator. The deployer cannot manage custom roles.
terraform {
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }

  backend "gcs" {
    prefix = "bootstrap/monitoring-notifications"
  }
}

variable "project_id" {
  type        = string
  description = "Production project that owns the log-based alert."
}

resource "google_project_iam_custom_role" "notification_rules" {
  project     = var.project_id
  role_id     = "DadetoLogNotificationRules"
  title       = "Dadeto log notification rules"
  description = "Manage the internal notification rules backing log-based alerts."
  permissions = [
    "logging.notificationRules.create",
    "logging.notificationRules.delete",
    "logging.notificationRules.get",
    "logging.notificationRules.list",
    "logging.notificationRules.update",
  ]
}

resource "google_project_iam_member" "terraform_notification_rules" {
  project = var.project_id
  role    = google_project_iam_custom_role.notification_rules.name
  member  = "serviceAccount:terraform@${var.project_id}.iam.gserviceaccount.com"
}

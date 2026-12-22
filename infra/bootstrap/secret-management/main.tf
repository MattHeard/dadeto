# Applied by a project administrator. The deployer cannot manage custom roles.
terraform {
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }

  backend "gcs" {
    prefix = "bootstrap/secret-management"
  }
}

variable "project_id" {
  type        = string
  description = "Project containing Dadeto secrets."
}

data "google_project" "target" {
  project_id = var.project_id
}

locals {
  deployer = "serviceAccount:terraform@${var.project_id}.iam.gserviceaccount.com"
  root     = "projects/${data.google_project.target.number}/secrets/dadeto-"
  runtime = [
    "openai-api-key-prod",
    "stripe-secret-key-prod",
    "stripe-webhook-secret-prod",
    "stripe-secret-key-test",
    "stripe-webhook-secret-test",
  ]
  billing = [
    "stripe-secret-key-prod",
    "stripe-webhook-secret-prod",
    "stripe-checkout-key-prod",
    "stripe-audit-key-prod",
    "stripe-readiness-key-prod",
    "stripe-refunds-key-prod",
  ]
  runtime_permissions = [
    "secretmanager.secrets.get",
    "secretmanager.secrets.getIamPolicy",
    "secretmanager.secrets.setIamPolicy",
    "secretmanager.versions.add",
  ]
  scopes = {
    Runtime = {
      permissions = local.runtime_permissions
      expression  = join(" || ", [for id in local.runtime : "resource.name == '${local.root}${id}'"])
    }
    Marketing = {
      permissions = ["secretmanager.secrets.get"]
      expression  = "resource.name == '${local.root}prod-marketing-read'"
    }
    BillingMetadata = {
      permissions = ["secretmanager.secrets.getIamPolicy", "secretmanager.versions.get"]
      expression = join(" || ", [for id in local.billing :
        "resource.name == '${local.root}${id}' || resource.name.startsWith('${local.root}${id}/versions/')"
      ])
    }
    Ephemeral = {
      permissions = concat(local.runtime_permissions, [
        "secretmanager.secrets.delete",
        "secretmanager.versions.get",
        "secretmanager.versions.enable",
        "secretmanager.versions.disable",
        "secretmanager.versions.destroy",
      ])
      expression = join(" || ", [for prefix in ["stripe-secret-key-t-", "stripe-webhook-secret-t-"] :
        "resource.name.startsWith('${local.root}${prefix}')"
      ])
    }
  }
}

# CreateSecret checks the parent project before a secret exists.
resource "google_project_iam_custom_role" "create" {
  project     = var.project_id
  role_id     = "DadetoSecretCreate"
  title       = "Dadeto secret creation"
  permissions = ["secretmanager.secrets.create"]
}

resource "google_project_iam_member" "create" {
  project = var.project_id
  member  = local.deployer
  role    = google_project_iam_custom_role.create.name
}

resource "google_project_iam_custom_role" "scoped" {
  for_each    = local.scopes
  project     = var.project_id
  role_id     = "DadetoSecret${each.key}"
  title       = "Dadeto secret ${each.key}"
  permissions = each.value.permissions
}

resource "google_project_iam_member" "scoped" {
  for_each = local.scopes
  project  = var.project_id
  member   = local.deployer
  role     = google_project_iam_custom_role.scoped[each.key].name
  condition {
    title      = "DadetoSecret${each.key}"
    expression = each.value.expression
  }
}

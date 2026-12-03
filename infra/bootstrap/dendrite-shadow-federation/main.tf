terraform {
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }

  backend "gcs" {}
}

provider "google" {
  project = "irien-465710"
}

locals {
  project_id    = "irien-465710"
  repository_id = "625580752"
  workflow_ref  = "MattHeard/dadeto/.github/workflows/dendrite-shadow-prices.yml@refs/heads/main"
}

resource "google_iam_workload_identity_pool" "dendrite_shadow" {
  project                   = local.project_id
  workload_identity_pool_id = "dendrite-shadow-publisher"
  display_name              = "Dendrite shadow publisher"
}

resource "google_iam_workload_identity_pool_provider" "github" {
  project                            = local.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.dendrite_shadow.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-actions"

  attribute_mapping = {
    "google.subject"          = "assertion.sub"
    "attribute.repository_id" = "assertion.repository_id"
  }
  attribute_condition = "assertion.repository_id == '${local.repository_id}' && assertion.workflow_ref == '${local.workflow_ref}'"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "publisher" {
  service_account_id = "projects/${local.project_id}/serviceAccounts/dendrite-shadow-prices@${local.project_id}.iam.gserviceaccount.com"
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.dendrite_shadow.name}/attribute.repository_id/${local.repository_id}"
}

output "github_workload_identity_provider" {
  value = google_iam_workload_identity_pool_provider.github.name
}

# Stage identities before the operator grants access and before runtime cutover.
# Keep these independent of the purchase switch so shutdown preserves settlement.
resource "google_service_account" "billing_runtime" {
  for_each = var.environment == "prod" ? {
    reads     = "Catalog and purchase status"
    checkout  = "Stripe Checkout session creation"
    webhook   = "Stripe webhook verification and settlement"
    refunds   = "Stripe refund submission"
    audit     = "Stripe reconciliation and suspension"
    readiness = "Stripe live configuration checks"
  } : {}

  account_id   = "dadeto-prod-${each.key}"
  display_name = "Dadeto billing - ${each.value}"
}

# Operator-managed secret grants must be in place before opting in.
resource "google_service_account_iam_member" "billing_deployer" {
  for_each           = local.billing_principals
  service_account_id = google_service_account.billing_runtime[each.key].name
  role               = "roles/iam.serviceAccountUser"
  member             = local.terraform_service_account_member
}

resource "google_project_iam_member" "billing_firestore" {
  for_each = { for component in local.billing_principals : component => component if component != "readiness" }
  project  = var.project_id
  role     = "roles/datastore.user"
  member   = google_service_account.billing_runtime[each.key].member
}

locals {
  split_refunds       = local.playwright_enabled || local.billing_routes.refunds.dedicated
  billing_principals  = setunion(toset(keys(local.billing_versions)), local.billing_routes.refunds.dedicated ? toset(["reads"]) : toset([]))
  billing_reads_email = local.billing_routes.refunds.dedicated ? google_service_account.billing_runtime["reads"].email : local.cloud_function_runtime_service_account_email
  billing_emails = {
    for component, route in local.billing_routes : component => route.dedicated ? google_service_account.billing_runtime[component].email : local.cloud_function_runtime_service_account_email
  }
}

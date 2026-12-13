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

resource "google_storage_bucket" "dendrite_shadow_price_history" {
  count = var.environment == "prod" ? 1 : 0

  name                        = "${var.project_id}-dendrite-shadow-prices"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  lifecycle {
    prevent_destroy = true
  }
}

resource "google_service_account" "dendrite_shadow_price_publisher" {
  count = var.environment == "prod" ? 1 : 0

  account_id   = "dendrite-shadow-prices"
  display_name = "Dendrite shadow price publisher"
}

resource "google_storage_bucket_iam_member" "dendrite_shadow_price_publisher" {
  for_each = var.environment == "prod" ? toset([
    "roles/storage.objectCreator",
    "roles/storage.objectViewer",
  ]) : toset([])

  bucket = google_storage_bucket.dendrite_shadow_price_history[0].name
  role   = each.value
  member = google_service_account.dendrite_shadow_price_publisher[0].member
}

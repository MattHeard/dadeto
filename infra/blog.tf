variable "blog_phase" {
  type    = string
  default = "off"
  validation {
    condition     = contains(["off", "prepare", "edge"], var.blog_phase)
    error_message = "Use off, prepare or edge."
  }
}

locals {
  blog_enabled      = var.environment == "prod" && var.blog_phase != "off"
  blog_edge         = local.blog_enabled && var.blog_phase == "edge"
  blog_sites        = local.blog_enabled ? { production = "mattheard.net", staging = "staging.mattheard.net" } : {}
  blog_hosts        = local.blog_enabled ? merge(local.blog_sites, { www = "www.mattheard.net" }) : {}
  certificate_hosts = local.blog_enabled ? toset(concat(values(local.blog_hosts), var.lb_cert_domains)) : toset([])
  blog_pages        = split("\n", chomp(file("${path.module}/blog-pages.txt")))
  blog_dirs         = [for page in local.blog_pages : trimsuffix(page, "/index.html") if endswith(page, "/index.html")]
  blog_rewrites = merge(
    { for dir in local.blog_dirs : "${dir}/" => "${dir}/index.html" },
    { for page in local.blog_pages : trimsuffix(page, ".html") => page if !endswith(page, "/index.html") }
  )
  blog_redirects = merge(
    { for dir in compact(local.blog_dirs) : dir => "${dir}/" },
    { for dir in local.blog_dirs : "${dir}/index" => "${dir}/" }
  )
}

resource "google_storage_bucket" "blog" {
  for_each                    = local.blog_sites
  name                        = each.value
  location                    = var.region
  uniform_bucket_level_access = true
  website {
    main_page_suffix = "index.html"
    not_found_page   = "404.html"
  }
  versioning { enabled = true }
  lifecycle_rule {
    action { type = "Delete" }
    condition {
      with_state                 = "ARCHIVED"
      days_since_noncurrent_time = 30
    }
  }
  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = local.enable_lb
      error_message = "Blog mirrors require the production load balancer."
    }
  }
}

resource "google_storage_bucket_iam_member" "blog_public" {
  for_each = google_storage_bucket.blog
  bucket   = each.value.name
  role     = "roles/storage.objectViewer"
  member   = "allUsers"
}

resource "google_compute_backend_bucket" "blog" {
  for_each    = local.blog_enabled ? { production = google_storage_bucket.blog["production"] } : {}
  name        = "blog-${each.key}"
  bucket_name = each.value.name
  enable_cdn  = true
  cdn_policy {
    cache_mode       = "USE_ORIGIN_HEADERS"
    negative_caching = false
  }
  depends_on = [google_project_service.compute]
}

resource "google_project_service" "blog" {
  for_each           = local.blog_enabled ? toset(["certificatemanager.googleapis.com", "iamcredentials.googleapis.com", "sts.googleapis.com"]) : toset([])
  service            = each.value
  disable_on_destroy = false
}

resource "google_iam_workload_identity_pool" "blog" {
  count                     = local.blog_enabled ? 1 : 0
  workload_identity_pool_id = "blog-actions"
  depends_on                = [google_project_service.blog]
}

resource "google_iam_workload_identity_pool_provider" "blog" {
  count                              = local.blog_enabled ? 1 : 0
  workload_identity_pool_id          = google_iam_workload_identity_pool.blog[0].workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.repository" = "assertion.repository"
  }
  attribute_condition = "assertion.repository == 'MattHeard/dadeto' && assertion.ref == 'refs/heads/main' && assertion.workflow_ref == 'MattHeard/dadeto/.github/workflows/blog-prod.yml@refs/heads/main'"
  oidc { issuer_uri = "https://token.actions.githubusercontent.com" }
}

resource "google_service_account" "blog" {
  count      = local.blog_enabled ? 1 : 0
  account_id = "blog-publisher"
}

resource "google_service_account_iam_member" "blog" {
  count              = local.blog_enabled ? 1 : 0
  service_account_id = google_service_account.blog[0].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.blog[0].name}/attribute.repository/MattHeard/dadeto"
}

resource "google_storage_bucket_iam_member" "blog_publish" {
  for_each = google_storage_bucket.blog
  bucket   = each.value.name
  role     = "roles/storage.objectUser"
  member   = "serviceAccount:${google_service_account.blog[0].email}"
}

resource "google_certificate_manager_dns_authorization" "blog" {
  for_each   = local.certificate_hosts
  name       = "blog-${replace(each.value, ".", "-")}"
  domain     = each.value
  type       = "PER_PROJECT_RECORD"
  depends_on = [google_project_service.blog]
}

resource "google_certificate_manager_certificate" "blog" {
  for_each = google_certificate_manager_dns_authorization.blog
  name     = each.value.name
  managed {
    domains            = [each.key]
    dns_authorizations = [each.value.id]
  }
}

resource "google_certificate_manager_certificate_map" "blog" {
  count      = local.blog_enabled ? 1 : 0
  name       = "blog-shared"
  depends_on = [google_project_service.blog]
}

resource "google_certificate_manager_certificate_map_entry" "blog" {
  for_each     = google_certificate_manager_certificate.blog
  name         = each.value.name
  map          = google_certificate_manager_certificate_map.blog[0].name
  certificates = [each.value.id]
  hostname     = each.key
}

output "blog_setup" {
  value = local.blog_enabled ? {
    dns               = { for host, auth in google_certificate_manager_dns_authorization.blog : host => auth.dns_resource_record }
    BLOG_WIF_PROVIDER = google_iam_workload_identity_pool_provider.blog[0].name
    BLOG_PUBLISHER    = google_service_account.blog[0].email
    BLOG_EDGE_IP      = google_compute_global_address.dendrite[0].address
  } : null
}

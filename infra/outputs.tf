output "firebase_web_app_config" {
  value = local.firebase_web_app_config
}

output "identity_platform_tenant" {
  value = {
    name       = google_identity_platform_tenant.environment.name
    id         = google_identity_platform_tenant.environment.id
    project_id = var.project_id
  }
}

output "effective_environment" {
  description = "Deployment environment that Terraform evaluated"
  value       = var.environment
}

output "effective_project_level_environment" {
  description = "Project-level environment value seen during plan"
  value       = var.project_level_environment
}

output "manage_project_level_resources" {
  description = "Whether project-level resources will be managed"
  value       = local.manage_project_level_resources
}

output "manage_firestore_services" {
  description = "Whether Firestore services are managed in this run"
  value       = local.manage_firestore_services
}

output "function_endpoint_registry_url" {
  description = "Stable public HTTPS URL for the production function endpoint registry"
  value       = var.environment == "prod" ? local.function_endpoint_registry_url : null
}

output "playwright_job_name" {
  description = "Name of the Playwright Cloud Run job"
  value       = local.playwright_enabled ? google_cloud_run_v2_job.playwright[0].name : null
}

output "playwright_region" {
  description = "Region for the Playwright Cloud Run job"
  value       = local.playwright_enabled ? var.region : null
}

output "lb_ip" {
  description = "Global LB IPv4"
  value       = local.enable_lb ? google_compute_global_address.dendrite[0].address : null
}

output "codex_vm_name" {
  description = "Name of the production Codex administration VM"
  value       = local.codex_vm_enabled ? google_compute_instance.codex_vm[0].name : null
}

output "codex_vm_zone" {
  description = "Zone of the production Codex administration VM"
  value       = local.codex_vm_enabled ? google_compute_instance.codex_vm[0].zone : null
}

output "codex_vm_internal_ip" {
  description = "Internal IP address of the production Codex administration VM"
  value       = local.codex_vm_enabled ? google_compute_instance.codex_vm[0].network_interface[0].network_ip : null
}


output "playwright_billing_origin" {
  description = "Ephemeral browser origin for Stripe Checkout returns"
  value       = local.gcs_proxy_uri
}

output "gcp_release_commit" {
  description = "Git commit recorded by the last production Terraform apply"
  value       = var.gcp_release_commit
}

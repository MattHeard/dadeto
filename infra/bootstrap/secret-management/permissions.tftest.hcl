mock_provider "google" {
  mock_data "google_project" {
    defaults = { number = "123456789" }
  }
}

run "deployer_boundaries" {
  variables {
    project_id = "fixture-project"
  }

  assert {
    condition = (
      google_project_iam_member.create.member == "serviceAccount:terraform@fixture-project.iam.gserviceaccount.com" &&
      google_project_iam_member.create.role == google_project_iam_custom_role.create.name &&
      google_project_iam_member.create.project == var.project_id &&
      toset(google_project_iam_custom_role.create.permissions) == toset(["secretmanager.secrets.create"])
    )
    error_message = "Only creation needs unconditional project scope."
  }

  assert {
    condition = (
      toset(keys(google_project_iam_member.scoped)) == toset(["Marketing", "BillingMetadata", "Runtime", "Ephemeral"]) &&
      alltrue([for k, grant in google_project_iam_member.scoped :
        grant.project == var.project_id && grant.member == google_project_iam_member.create.member &&
        grant.role == google_project_iam_custom_role.scoped[k].name &&
        !contains(google_project_iam_custom_role.scoped[k].permissions, "secretmanager.versions.access")
      ])
    )
    error_message = "Bind only the expected roles to Terraform without payload access."
  }

  assert {
    condition = (
      toset(google_project_iam_custom_role.scoped["Runtime"].permissions) == toset([
        "secretmanager.secrets.get", "secretmanager.secrets.getIamPolicy",
        "secretmanager.secrets.setIamPolicy", "secretmanager.versions.add"
      ]) &&
      toset(split(" || ", one(google_project_iam_member.scoped["Runtime"].condition).expression)) == toset([
        for id in ["stripe-secret-key-prod", "stripe-webhook-secret-prod", "stripe-secret-key-test", "stripe-webhook-secret-test", "openai-api-key-prod"] :
        "resource.name == 'projects/123456789/secrets/dadeto-${id}'"
      ])
    )
    error_message = "Runtime policy and rotation require exact names, never a production prefix."
  }

  assert {
    condition = (
      toset(google_project_iam_custom_role.scoped["Ephemeral"].permissions) == setunion(toset(google_project_iam_custom_role.scoped["Runtime"].permissions), toset([
        "secretmanager.secrets.delete", "secretmanager.versions.get", "secretmanager.versions.enable",
        "secretmanager.versions.disable", "secretmanager.versions.destroy"
      ])) &&
      one(google_project_iam_member.scoped["Ephemeral"].condition).expression == "resource.name.startsWith('projects/123456789/secrets/dadeto-stripe-secret-key-t-') || resource.name.startsWith('projects/123456789/secrets/dadeto-stripe-webhook-secret-t-')"
    )
    error_message = "Limit destructive lifecycle permissions to the two disposable prefixes."
  }

  assert {
    condition = (
      toset(google_project_iam_custom_role.scoped["Marketing"].permissions) == toset(["secretmanager.secrets.get"]) &&
      one(google_project_iam_member.scoped["Marketing"].condition).expression == "resource.name == 'projects/123456789/secrets/dadeto-prod-marketing-read'" &&
      toset(google_project_iam_custom_role.scoped["BillingMetadata"].permissions) == toset(["secretmanager.secrets.getIamPolicy", "secretmanager.versions.get"]) &&
      toset(split(" || ", one(google_project_iam_member.scoped["BillingMetadata"].condition).expression)) == toset(flatten([
        for suffix in ["secret-key", "webhook-secret", "checkout-key", "audit-key", "readiness-key", "refunds-key"] : [
          "resource.name == 'projects/123456789/secrets/dadeto-stripe-${suffix}-prod'",
          "resource.name.startsWith('projects/123456789/secrets/dadeto-stripe-${suffix}-prod/versions/')"
        ]
      ]))
    )
    error_message = "Marketing and billing inspection must stay metadata-only."
  }
}

mock_provider "google" {
  mock_resource "google_project_iam_custom_role" {
    defaults = {
      name = "projects/fixture-project/roles/DadetoLogNotificationRules"
    }
  }
}

run "only_notification_rules_for_the_deployer" {
  variables {
    project_id = "fixture-project"
  }

  assert {
    condition = toset(google_project_iam_custom_role.notification_rules.permissions) == toset([
      "logging.notificationRules.create",
      "logging.notificationRules.delete",
      "logging.notificationRules.get",
      "logging.notificationRules.list",
      "logging.notificationRules.update",
    ])
    error_message = "Limit the custom role to log notification rules."
  }

  assert {
    condition = (
      google_project_iam_member.terraform_notification_rules.project == var.project_id &&
      google_project_iam_member.terraform_notification_rules.member == "serviceAccount:terraform@fixture-project.iam.gserviceaccount.com" &&
      google_project_iam_member.terraform_notification_rules.role == "projects/fixture-project/roles/DadetoLogNotificationRules"
    )
    error_message = "Bind the project custom role only to its Terraform account."
  }
}

# Terraform monitoring access

The previous apply left the existing log alert unchanged, so it did not test
notification rule creation. The deployed account's 19 direct project roles
provided no custom role management permissions. Keep the notification role
and its binding in the administrator bootstrap described in infra/README.md.
The production root moves the old grant to a dedicated resource so Terraform
can create the narrower grant before destroying the old one.

Run the infrastructure Jest tests and Terraform Validate, including the mock
bootstrap test. These checks do not prove live alert creation. Review the
administrator plan and verify the production policies after rollout.

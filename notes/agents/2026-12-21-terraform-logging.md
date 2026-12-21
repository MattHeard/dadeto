# Removing Terraform's Logs Configuration Writer grant

Manual revocation would leave the role in the production Terraform map, so a
later apply could restore it. A search of infrastructure and deployment scripts
found only the grant itself. No visible Logging API calls from the Terraform
identity appeared in the 90-day audit sample.

Remove only the logging_config_writer entry in infra/main.tf. Local Terraform
on this host permits formatting only. Use the Terraform Validate workflow for
backend-disabled initialization and validation. Test environments skip the
production role map. Check the production plan for removal of only this member
from roles/logging.configWriter and verify the project policy after apply.
Terraform still has project IAM administration and can regrant access.

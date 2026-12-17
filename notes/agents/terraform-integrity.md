# Terraform integrity (dadeto-aftr)

The setup action installed the CLI before a later step could check its archive.
No workflow consumed wrapper outputs. Use infra/install-terraform.sh after checkout.
For upgrades, verify the release SHA256SUMS signature against HashiCorp's published
fingerprint, then review the version and both Linux digests together in a PR.
For provider upgrades run terraform init -backend=false -upgrade in a clean
infra directory and review all lockfile changes in a PR. Keep CI read-only.

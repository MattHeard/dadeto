#!/usr/bin/env bash
# Verify new hashes against the signed SHA256SUMS before updating this file.
set -euo pipefail
version=1.13.3
case "$(uname -sm)" in
  'Linux x86_64')
    arch=amd64
    digest=71fc43d92ea09907be5d416d2405a6a9c2d1ceaed633f5e175c0af26e8c4b365 ;;
  'Linux aarch64')
    arch=arm64
    digest=fa82fb1b08354573467557f33e6a15e7f9e1bba74eb15492f151ca27525d2acc ;;
  *) echo 'Unsupported Terraform runner' >&2; exit 1 ;;
esac
bin=$(mktemp -d)
cd "$bin"
curl --fail --silent --show-error --location --proto '=https' --retry 3 \
  "https://releases.hashicorp.com/terraform/$version/terraform_${version}_linux_${arch}.zip" \
  -o terraform.zip
echo "$digest  terraform.zip" | sha256sum --check
unzip -q terraform.zip terraform
echo "$bin" >> "${GITHUB_PATH:?}"

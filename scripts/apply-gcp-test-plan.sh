#!/usr/bin/env bash
set -euo pipefail

environment=${1:?Ephemeral test environment is required}
[[ $environment =~ ^t-[0-9a-f]{8}$ ]]

apply_log=$(mktemp)
trap 'rm -f "$apply_log"' EXIT

if terraform apply -no-color -lock-timeout=5m -auto-approve tfplan 2>&1 | tee "$apply_log"; then
  exit 0
fi

if [[ $(grep -c "│ Error:" "$apply_log") != 1 ]] || ! grep -Eq "Error code 13, message: Gen1 operation for function projects/[^/]+/locations/[^/]+/functions/$environment-submit-new-story failed: Error in the build environment\." "$apply_log"; then
  exit 1
fi

printf '%s\n' 'Retrying the submit-new-story deployment after the Gen 1 build-environment error.'
terraform plan -lock-timeout=5m -input=false -var="environment=$environment" -out=tfplan
terraform apply -lock-timeout=5m -auto-approve tfplan
